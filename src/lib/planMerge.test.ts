import { test } from "node:test";
import assert from "node:assert/strict";
import { mergePlan } from "./planMerge.ts";
import { nextSendStep, type Draft, type SentMark } from "./moneySend.ts";
import { clashNote, createPlanSender } from "./planSender.ts";
import type { MoneyFile, PlanState } from "./moneyTypes.ts";

// Every figure here is invented.
const base = (over: Partial<PlanState> = {}): PlanState => ({ version: 4, updated_at: "a", target: 25, plans: [{ id: 1, name: "Trip", amt: 900, m: 2, on: true }], next_id: 2, names: ["A", "B"],
  ratings: { travel: [3, 3] }, later: [4, 4], now: {}, budgets: { travel: 5000 }, min_save: 15, lens: true, use: false, mix_targets: {}, deferral_pct: 0, tax_gains: 0, ...over });
const desk = (over: Partial<PlanState> = {}) => base({ version: 5, updated_at: "b", ...over });
const file = (plan: PlanState) => ({ plan, built_at: new Date().toISOString() }) as unknown as MoneyFile;
const sofa = { id: 2, name: "Sofa", amt: 3000, m: 3, on: true };

test("a held edit goes onto a newer plan without undoing what was saved there", () => {
  const theirs = desk({ budgets: { travel: 5000, gifts: 800 }, plans: [...base().plans, sofa], next_id: 3 });
  const { state, clash } = mergePlan(base(), theirs, base({ target: 30 }));
  assert.deepEqual(clash, []);
  assert.deepEqual(state, { ...theirs, target: 30 });
});

test("changes to different lines and plans both stay; a plan removed here goes; two new plans with one number both stay", () => {
  const theirs = desk({ ratings: { travel: [3, 5] }, plans: [...base().plans, sofa], next_id: 3 });
  const mine = base({ ratings: { travel: [3, 3], gifts: [1, 1] }, plans: [{ id: 2, name: "Desk chair", amt: 400, m: 1, on: true }], next_id: 3 });
  const { state, clash } = mergePlan(base(), theirs, mine);
  assert.deepEqual(clash, []);
  assert.deepEqual(state.ratings, { travel: [3, 5], gifts: [1, 1] });
  assert.deepEqual(state.plans.map((p) => [p.id, p.name]), [[2, "Sofa"], [3, "Desk chair"]]);
  assert.equal(state.next_id, 4);
  assert.deepEqual(mergePlan(base(), desk({ budgets: {} }), base({ target: 30 })).state.budgets, {});     // a budget cleared on the desk stays cleared
});

test("the same thing changed in both places is named, and the phone's value is the one a Send now uses", () => {
  const theirs = desk({ target: 40, plans: [{ ...base().plans[0], amt: 1200 }] });
  const { state, clash } = mergePlan(base(), theirs, base({ target: 30, plans: [{ ...base().plans[0], amt: 700 }] }));
  assert.deepEqual(clash, ["savings target", "“Trip”"]);
  assert.deepEqual([state.target, state.plans[0].amt], [30, 700]);
  assert.deepEqual(mergePlan(base(), desk({ target: 30 }), base({ target: 30 })).clash, []);               // both made the same change
});

test("our own edit in the saved plan is not someone else's: a later edit that turns it back still counts", () => {
  const sent = base({ target: 30 }), draft: Draft = { base: 4, state: base({ min_save: 10 }), from: base() };   // sent 30, then back to 25
  const mark: SentMark = { base: 4, at: Date.now(), sig: JSON.stringify(sent) };
  const own = nextSendStep(draft, mark, file(desk({ target: 30 })), false), more = nextSendStep(draft, mark, file(desk({ version: 6, target: 30, budgets: {} })), false);
  assert.ok(own.action === "send" && own.draft.state.target === 25 && own.draft.state.min_save === 10);
  assert.ok(more.action === "send" && more.draft.state.target === 25 && Object.keys(more.draft.state.budgets).length === 0);   // and a save after ours is kept
});

test("the app's own send carries both; a clash is held, asked about once, and sent only on Send now", async () => {
  const run = (plan: PlanState) => {
    let draft: Draft | null = { base: 4, state: base({ target: 30 }), from: base() }, sent: Draft | null = null, status = "";
    const s = createPlanSender({ loadDraft: () => draft, setDraft: (d) => { draft = d; }, lastSent: () => null, clearSent: () => {}, file: () => file(plan),
      save: async (d) => { sent = d; return ""; }, setStatus: (x) => { status = x; }, setWaiting: () => {}, setSending: () => {}, sentNote: "sent" });
    return { s, sent: () => sent, status: () => status, draft: () => draft };
  };
  const a = run(desk({ budgets: { gifts: 800 } }));
  await a.s.trySend();
  assert.deepEqual([a.sent()!.base, a.sent()!.state.target, a.sent()!.state.budgets], [5, 30, { gifts: 800 }]);
  const b = run(desk({ target: 40, budgets: { gifts: 800 } }));
  await b.s.trySend();
  assert.equal(b.sent(), null);
  assert.equal(b.status(), clashNote(["savings target"]));
  assert.equal(b.draft()!.base, 4);
  await b.s.trySend(true);
  assert.deepEqual([b.sent()!.state.target, b.sent()!.state.budgets], [30, { gifts: 800 }]);
});
