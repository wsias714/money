import { test } from "node:test";
import assert from "node:assert/strict";
import { afterApplied, nextSendStep, sendStatus } from "./moneySend.ts";
import type { MoneyFile, PlanState } from "./moneyTypes.ts";

// Every figure here is invented. Only the plan version matters to the send rules.
const file = (version: number, saved: object = {}, built = 0) => ({ built_at: new Date(built).toISOString(), plan: { version, ...saved } }) as unknown as MoneyFile;
const state = (target: number) => ({ target }) as unknown as PlanState;
const NOW = 1_000_000_000_000;
const min = (n: number) => n * 60_000;

test("a held edit goes out when nothing is waiting", () => {
  const s = nextSendStep({ base: 4, state: state(20) }, null, file(4), false);
  assert.deepEqual(s, { action: "send", draft: { base: 4, state: state(20) }, clearMark: false });
});

test("a second edit waits behind the first instead of sending with the same base", () => {
  const sentAt = NOW - min(2);
  const mark = { base: 4, at: sentAt, sig: JSON.stringify(state(20)) };
  assert.equal(nextSendStep({ base: 4, state: state(25) }, mark, file(4), false).action, "wait");
});

test("once the first edit shows in the file, the next goes out rebuilt on the new version", () => {
  const mark = { base: 4, at: NOW - min(16), sig: JSON.stringify(state(20)) };
  const s = nextSendStep({ base: 4, state: state(25) }, mark, file(5, state(20)), false);
  assert.deepEqual(s, { action: "send", draft: { base: 5, state: state(25), from: file(5, state(20)).plan }, clearMark: true });
  assert.equal(afterApplied({ base: 4, state: state(25) }, mark), "resend");
  assert.equal(afterApplied({ base: 4, state: state(20) }, mark), "drop");
  assert.equal(afterApplied(null, mark), "none");
});

test("a waiting edit is rebuilt on the saved plan even after the sent mark is gone", () => {
  const from = file(4, state(20)).plan;
  const s = nextSendStep({ base: 4, state: state(25), from }, null, file(5, state(20)), false);
  assert.deepEqual(s, { action: "send", draft: { base: 5, state: { target: 25, version: 5, updated_at: undefined }, from: file(5, state(20)).plan }, clearMark: false });
  // a draft held by an older build does not say what it began on: ask, never overwrite unseen
  assert.deepEqual(nextSendStep({ base: 4, state: state(25) }, null, file(5), false), { action: "clash", what: ["plan"] });
});

test("an edit is refused only by a file built well after it was sent, and Send now tries again", () => {
  const mark = { base: 4, at: NOW, sig: "x" };
  assert.equal(sendStatus(mark, file(4, {}, NOW - min(180))), "waiting");                    // an old copy, or a desk asleep: no verdict, however late it is
  assert.equal(sendStatus(mark, file(4, {}, NOW + min(20))), "waiting");                     // 20 minutes is still inside a slow tick
  const late = file(4, {}, NOW + min(46));
  assert.equal(sendStatus(mark, late), "refused");
  assert.equal(nextSendStep({ base: 4, state: state(25) }, mark, late, false).action, "refused");
  const forced = nextSendStep({ base: 4, state: state(25) }, mark, late, true);              // the person's own retry: same base, mark cleared
  assert.deepEqual(forced, { action: "send", draft: { base: 4, state: state(25) }, clearMark: true });
});

test("nothing held, or no file yet, does nothing", () => {
  assert.deepEqual(nextSendStep(null, null, file(1), true), { action: "idle" });
  assert.deepEqual(nextSendStep({ base: 1, state: state(1) }, null, null, true), { action: "idle" });
});

test("an edit the desk turned down because someone else saved first is refused, not taken as applied", () => {
  const mark = { base: 4, at: NOW - min(5), sig: JSON.stringify(state(20)) };
  assert.equal(sendStatus(mark, file(5, state(35))), "refused");
  assert.equal(nextSendStep({ base: 4, state: state(20) }, mark, file(5, state(35)), false).action, "refused");
  assert.deepEqual(nextSendStep({ base: 4, state: state(20) }, mark, file(5, state(35)), true), { action: "send", draft: { base: 5, state: state(20), from: file(5, state(35)).plan }, clearMark: true });
});

test("the desk's own tidying (key order, spaces, defaults, version and date) still counts as applied", () => {
  const sent = { version: 4, updated_at: "a", target: 20, budgets: { b: 2, a: 1 }, plans: [{ id: 1, name: "New  kitchen ", amt: 5 }] };
  const saved = { updated_at: "b", target: 20, budgets: { a: 1, b: 2 }, plans: [{ amt: 5, id: 1, name: "New kitchen" }], drift_pts: 5 };
  assert.equal(sendStatus({ base: 4, at: NOW, sig: JSON.stringify(sent) }, file(5, saved)), "applied");
  assert.equal(sendStatus({ base: 4, at: NOW, sig: JSON.stringify(sent) }, file(6, { target: 1 })), "applied");   // two versions on: ours may be the one between
});

test("a plan held since before the desk retired a field is sent again without it", () => {
  const old = { ...state(25), tax_dcap: 0, tax_ncpt_defer: 1 };
  const late = file(4, state(20), 60 * 60_000);
  const mark = { base: 4, at: 0, sig: JSON.stringify(old) };
  assert.equal(sendStatus(mark, late), "none");
  const s = nextSendStep({ base: 4, state: old }, mark, late, false);
  assert.equal(s.action, "send");
  assert.equal(s.action === "send" && JSON.stringify(s.draft.state).includes("tax_dcap"), false);
});
