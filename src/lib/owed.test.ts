import { test } from "node:test";
import assert from "node:assert/strict";
import { inDays, isLate, owedList, type Owed } from "./owed.ts";

const o = (id: string, by: string, got = ""): Owed => ({ id, what: "refund", amount: 10, by, date: "2026-11-01", merchant: "Kettle", got, from: "" });

test("late first, then by date; an arrival shows for two weeks", () => {
  const list = owedList([o("a", "2027-02-01"), o("b", "2027-01-05"), o("c", "2026-12-01"), o("d", "2026-12-01", "2026-12-20"), o("e", "2026-12-01", "2026-11-20")], "2026-12-27");
  assert.deepEqual(list.map((x) => x.id), ["c", "b", "a", "d"]);
  assert.deepEqual([isLate(list[0], "2026-12-27"), isLate(list[3], "2026-12-27")], [true, false]);
  assert.equal(inDays("2026-12-27", 14), "2027-01-10");
});
