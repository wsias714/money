import test from "node:test";
import assert from "node:assert/strict";
import { NO_WORD_MS, PENDING_MS, hear } from "./waiting.ts";
import { forget, prune, remember, shownFor } from "./recatPending.ts";

const T = 1_000_000;

test("shows the sent category while the file still has the old one", () => {
  const m = remember({}, "a1", ["Personal", "Home Services"], ["Personal", "Appliances"], T);
  assert.deepEqual(shownFor(m, "a1", "Personal", "Home Services", T + 60_000), { bucket: "Personal", category: "Appliances", pending: true });
});

test("believes the file once it has caught up", () => {
  const m = remember({}, "a1", ["Personal", "Home Services"], ["Personal", "Appliances"], T);
  assert.deepEqual(shownFor(m, "a1", "Personal", "Appliances", T + 60_000), { bucket: "Personal", category: "Appliances", pending: false });
});

test("believes the file when the desk set something else", () => {
  const m = remember({}, "a1", ["Personal", "Home Services"], ["Personal", "Appliances"], T);
  assert.deepEqual(shownFor(m, "a1", "Personal", "Dining", T + 60_000), { bucket: "Personal", category: "Dining", pending: false });
});

test("shows a change while the desk is asleep, and for six hours after the desk took it", () => {
  const H = 3600_000, now = (m: ReturnType<typeof remember>, h: number) => shownFor(m, "a1", "Personal", "Home Services", T + h * H).pending;
  const m = remember({}, "a1", ["Personal", "Home Services"], ["Personal", "Appliances"], T);
  assert.deepEqual([now(m, 1), now(m, 25), now(m, 90)], [true, true, true]);
  assert.equal(shownFor(m, "a1", "Personal", "Home Services", T + NO_WORD_MS + 1).pending, false);
  const taken = hear(m, "a1", "ok", () => true, T + 90 * H);
  assert.deepEqual([now(taken, 95), now(taken, 97)], [true, false]);
  assert.deepEqual(hear(m, "a1", "no", () => true), {});
  assert.equal(hear(m, "a1", "no", (e) => e.to[1] === "Dining"), m);                       // word about an earlier edit of the same charge
});

test("a charge that was not edited, or has no id, is left alone", () => {
  const m = remember({}, "a1", ["Personal", "Home Services"], ["Personal", "Appliances"], T);
  assert.equal(shownFor(m, "b2", "Personal", "Home Services", T).pending, false);
  assert.equal(shownFor(m, "", "Personal", "Home Services", T).pending, false);
  assert.deepEqual(remember({}, "", ["a", "b"], ["c", "d"], T), {});
});

test("undo forgets the change, and old entries are pruned", () => {
  const m = remember({}, "a1", ["Personal", "Home Services"], ["Personal", "Appliances"], T);
  assert.equal(shownFor(forget(m, "a1"), "a1", "Personal", "Home Services", T).pending, false);
  assert.deepEqual(prune(m, T + NO_WORD_MS + 1), {});
  assert.equal(forget(m, "zzz"), m);
});
