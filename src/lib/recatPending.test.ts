import test from "node:test";
import assert from "node:assert/strict";
import { PENDING_MS, forget, prune, remember, shownFor } from "./recatPending.ts";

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

test("stops showing a change after six hours", () => {
  const m = remember({}, "a1", ["Personal", "Home Services"], ["Personal", "Appliances"], T);
  assert.equal(shownFor(m, "a1", "Personal", "Home Services", T + PENDING_MS + 1).pending, false);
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
  assert.deepEqual(prune(m, T + PENDING_MS + 1), {});
  assert.equal(forget(m, "zzz"), m);
});
