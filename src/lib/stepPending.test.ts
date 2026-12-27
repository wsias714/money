import test from "node:test";
import assert from "node:assert/strict";
import { CHANCE_MS, NO_WORD_MS, hear } from "./waiting.ts";
import { rememberStep, stepsWaiting, withPendingSteps } from "./stepPending.ts";
import type { MoneyFile } from "./moneyTypes.ts";

const T = 1_000_000, DAY = "2030-12-20";
const file = (sent?: string) => ({ built_at: "1970-01-01T00:00:00Z", tax: { priorities: { year: 2030, as_of: DAY, rows: [{ id: "a", account: "A", state: "do", due: DAY, sent }, { id: "b", account: "B", state: "do", due: DAY }] } } }) as unknown as MoneyFile;
const shown = (m: MoneyFile) => m.tax.priorities!.rows.map((r) => r.sent);

test("a tick shows at once, and the file is believed once it says so", () => {
  const map = rememberStep({}, 2030, "a", undefined, true, DAY, T);
  assert.deepEqual(shown(withPendingSteps(file(), map, T + 1)), [DAY, undefined]);
  assert.equal(stepsWaiting(file(), map, T + 1), true);
  const caught = file("2030-12-21");
  assert.equal(withPendingSteps(caught, map, T + 1), caught);
  assert.equal(stepsWaiting(caught, map, T + 1), false);
});

test("unticking works before and after the file has the tick, and gives up after four days without word", () => {
  const ticked = rememberStep({}, 2030, "a", undefined, true, DAY, T);
  const undone = rememberStep(ticked, 2030, "a", DAY, false, DAY, T + 1);
  assert.deepEqual(shown(withPendingSteps(file(), undone, T + 2)), [undefined, undefined]);
  const later = rememberStep({}, 2030, "a", DAY, false, DAY, T);
  assert.deepEqual(shown(withPendingSteps(file(DAY), later, T + 1)), [undefined, undefined]);
  assert.deepEqual(shown(withPendingSteps(file(), ticked, T + NO_WORD_MS + 1)), [undefined, undefined]);
  assert.equal(stepsWaiting(null, ticked, T), false);
});

test("a file built well after the tick and still without it: the tick comes off and the row says so", () => {
  const queued = rememberStep({}, 2030, "a", undefined, true, DAY, T), map = hear(queued, "2030:a", "up", () => true, T);
  const at = (ms: number) => ({ ...file(), built_at: new Date(T + ms).toISOString() });
  assert.equal(withPendingSteps(at(CHANCE_MS - 60_000), map, T + CHANCE_MS).tax.priorities!.rows[0].sent, DAY);
  const row = withPendingSteps(at(CHANCE_MS + 1), map, T + CHANCE_MS + 2).tax.priorities!.rows[0];
  assert.deepEqual([row.sent, row.refused], [undefined, true]);
  assert.equal(stepsWaiting(at(CHANCE_MS + 1), map, T + CHANCE_MS + 2), false);
  // ticked without signal: still on the phone, so no file can have refused it
  assert.equal(withPendingSteps(at(9 * CHANCE_MS), queued, T + 9 * CHANCE_MS).tax.priorities!.rows[0].sent, DAY);
});
