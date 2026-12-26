import test from "node:test";
import assert from "node:assert/strict";
import { defaultStart, flowMonths, noRecord, totalSince, yearRows } from "./moneyFlows.ts";
import type { AccountHistory } from "./moneyTypes.ts";

const months = Array.from({ length: 36 }, (_, i) => `${2024 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`);
// made up: value from Jan 2024, deposits recorded from June 2024 (index 5), one known gap in May 2025 (index 16)
const h: AccountHistory = { months, from: "2024-06", value: months.map((_, i) => 1000 + i),
  in: months.map((_, i) => (i < 5 || i === 16 ? null : i % 6 === 0 ? 100 : 0)), out: months.map((_, i) => (i < 5 || i === 16 ? null : i === 20 ? 40 : 0)) };

test("the default window reaches back to the record and never less than 24 months", () => {
  assert.equal(defaultStart(h), 5);
  assert.equal(defaultStart({ ...h, from: "2026-01" }), 12);
  assert.equal(defaultStart({ ...h, from: undefined }), 12);
});

test("a total names the months it leaves out, and no record at all is not zero", () => {
  const t = totalSince(h, "in", 12);
  assert.equal(t.total, 400);
  assert.deepEqual(t.gaps, ["2025-05"]);
  assert.equal(totalSince({ ...h, in: months.map(() => null) }, "in").total, null);
});

test("years, months and the stretches with no record", () => {
  const ys = yearRows(h);
  assert.deepEqual(ys.map((y) => [y.year, y.in, y.out, y.part]), [["2026", 200, 0, false], ["2025", 200, 40, true], ["2024", 100, 0, true]]);
  assert.equal(ys[0].end, 1035);
  assert.deepEqual(noRecord(h), [[0, 4], [16, 16]]);
  assert.deepEqual(flowMonths(h).find((r) => r.out), { month: "2025-09", in: 0, out: 40 });
});
