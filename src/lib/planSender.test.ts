import { test } from "node:test";
import assert from "node:assert/strict";
import { BUSY, STILL_COMING, createPlanSender } from "./planSender.ts";
import type { Draft, SentMark } from "./moneySend.ts";
import type { MoneyFile, PlanState } from "./moneyTypes.ts";

// Every figure here is invented. Only the plan version matters to the send rules.
const file = (version: number, built = 0) => ({ built_at: new Date(built).toISOString(), plan: { version } }) as unknown as MoneyFile;
const state = (target: number) => ({ target }) as unknown as PlanState;

/** A sender over in-memory stand-ins, with a save the test finishes by hand. */
function rig() {
  let draft: Draft | null = { base: 4, state: state(20) };
  let mark: SentMark | null = null;
  const written: Draft[] = [];
  const statuses: string[] = [];
  let finish: (err: string) => void = () => {};
  const s = createPlanSender({
    loadDraft: () => draft,
    setDraft: (d) => { draft = d; },
    lastSent: () => mark,
    clearSent: () => { mark = null; },
    file: () => file(4),
    save: (d) => new Promise<string>((res) => {
      finish = (err) => { if (!err) { written.push(d); mark = { base: d.base, at: Date.now(), sig: JSON.stringify(d.state) }; } res(err); };
    }),
    setStatus: (t) => { statuses.push(t); },
    setWaiting: () => {},
    setSending: () => {},
    sentNote: "sent",
  });
  return { s, draft: () => draft, written, statuses, finish: (err = "") => finish(err) };
}

test("Discard while an upload is under way keeps the edits, since the upload still lands", async () => {
  const r = rig();
  const sending = r.s.trySend();
  assert.equal(r.s.sending(), true);
  assert.equal(r.s.discard(), false);                        // refused: the plan is already on its way
  assert.deepEqual(r.draft(), { base: 4, state: state(20) }); // so the phone still shows what the desk will apply
  assert.equal(r.statuses.at(-1), BUSY);
  r.finish();
  await sending;
  assert.equal(r.written.length, 1);
  assert.equal(r.s.sending(), false);
});

test("Discard before any upload starts drops the edits and nothing is written", () => {
  const r = rig();
  assert.equal(r.s.discard(), true);
  assert.equal(r.draft(), null);
  assert.equal(r.written.length, 0);
});

test("Discard is allowed again once the upload has finished, even if it failed", async () => {
  const r = rig();
  const sending = r.s.trySend();
  r.finish("Not sent: offline");
  await sending;
  assert.equal(r.written.length, 0);
  assert.equal(r.s.discard(), true);
  assert.equal(r.draft(), null);
});

test("a second send while one is under way does not start a second upload", async () => {
  const r = rig();
  const first = r.s.trySend();
  await r.s.trySend(true);
  r.finish();
  await first;
  assert.equal(r.written.length, 1);
});

test("discarding a refused edit also forgets it was sent, so the refusal is not shown again", () => {
  let draft: Draft | null = { base: 4, state: state(20) }, mark: SentMark | null = { base: 4, at: Date.now() - 40 * 60_000, sig: "x" };
  const s = createPlanSender({ loadDraft: () => draft, setDraft: (d) => { draft = d; }, lastSent: () => mark, clearSent: () => { mark = null; }, file: () => file(4, Date.now() + 10 * 60_000),
    save: async () => "", setStatus: () => {}, setWaiting: () => {}, setSending: () => {}, sentNote: "sent" });
  assert.equal(s.discard(), true);
  assert.equal(draft, null);
  assert.equal(mark, null);
});

test("Discard with an edit already sent to a sleeping desk says it may still be applied, and keeps the mark", () => {
  let draft: Draft | null = { base: 4, state: state(20) }, mark: SentMark | null = { base: 4, at: Date.now() - 31 * 60_000, sig: "x" }, status = "";
  const s = createPlanSender({ loadDraft: () => draft, setDraft: (d) => { draft = d; }, lastSent: () => mark, clearSent: () => { mark = null; }, file: () => file(4, Date.now() - 180 * 60_000),
    save: async () => "", setStatus: (x) => { status = x; }, setWaiting: () => {}, setSending: () => {}, sentNote: "sent" });
  assert.equal(s.discard(), true);
  assert.equal(draft, null);
  assert.ok(mark);
  assert.equal(status, STILL_COMING);
});
