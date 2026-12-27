import { test } from "node:test";
import assert from "node:assert/strict";
import { outState, settle, type OutItem } from "./outbox.ts";
import { moneyRecat } from "./inbox.ts";

const D = 86_400_000, T = Date.parse("2026-12-31T17:00:00-08:00");
const sent: OutItem = { p: moneyRecat("a", "Personal", "Travel", false, new Date(T)), at: T, up: T };

test("an edit sent to a sleeping desk is kept, so its refusal days later can be shown", () => {
  const later = settle([sent], { applied: [], dropped: [] }, T + 3.7 * D);
  assert.deepEqual(later.map(outState), ["sent"]);
  assert.deepEqual(settle(later, { dropped: [sent.p.id] }, T + 3.75 * D).map(outState), ["failed"]);
});

test("four days with no word says so, but never on the strength of the copy saved on the phone", () => {
  assert.deepEqual(settle([sent], undefined, T + 5 * D, false).map(outState), ["sent"]);
  const silent = settle([sent], { applied: [] }, T + 5 * D);
  assert.deepEqual(silent.map((x) => x.failed), ["silent"]);
  assert.equal(settle(silent, { applied: [] }, T + 9 * D), silent);                         // stays until dismissed
  const taken = settle(silent, { applied: [sent.p.id] }, T + 9 * D);                        // the desk woke and took it after all
  assert.deepEqual(taken.map(outState), ["done"]);
  assert.equal(settle(taken, {}, T + 10.1 * D).length, 0);
});
