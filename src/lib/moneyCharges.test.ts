import test from "node:test";
import assert from "node:assert/strict";
import { groupByMonth, monthsThrough, seriesOf, vendorsOf } from "./moneyCharges.ts";
import type { Charge } from "./moneyTypes.ts";

const C: Charge[] = [
  { d: "2026-12-03", a: 40, v: "Shop A", k: "clothing" },
  { d: "2026-11-20", a: 100, v: "Shop B", k: "clothing" },
  { d: "2026-10-02", a: 60, v: "Shop B", k: "clothing" },
  { d: "2025-12-15", a: 25, v: "Shop B", k: "needs" },
  { d: "2025-11-30", a: 999, v: "Too Old", k: "needs" },
];

test("monthsThrough is the 12 full months before this one, then this one", () => {
  const m = monthsThrough("2026-12-05");
  assert.equal(m.length, 13);
  assert.equal(m[0], "2025-12"); assert.equal(m[11], "2026-11"); assert.equal(m[12], "2026-12");
  assert.equal(monthsThrough("2026-01-02")[0], "2025-01");
});

test("seriesOf adds up each month and ignores months outside the list", () => {
  const s = seriesOf(C, monthsThrough("2026-12-05"));
  assert.equal(s[0], 25); assert.equal(s[10], 60); assert.equal(s[11], 100); assert.equal(s[12], 40);
  assert.equal(s.reduce((a, b) => a + b, 0), 225);
});

test("vendorsOf totals the full months only and paces the last three", () => {
  const v = vendorsOf(C, monthsThrough("2026-12-05"));
  assert.equal(v[0].name, "Shop B");
  const b = v.find((r) => r.name === "Shop B")!;
  assert.equal(b.n12, 185); assert.equal(b.n3, 160 / 3); assert.equal(b.count, 3); assert.equal(b.last, "2026-11-20");
  assert.equal(v.find((r) => r.name === "Shop A"), undefined);   // seen only this month so far: not in the 12-month list
});

test("groupByMonth keeps the order and totals each month", () => {
  const g = groupByMonth(C);
  assert.deepEqual(g.map((x) => [x.month, x.total, x.rows.length]), [["2026-12", 40, 1], ["2026-11", 100, 1], ["2026-10", 60, 1], ["2025-12", 25, 1], ["2025-11", 999, 1]]);
});

test("vendorsOf counts only the full months, and a vendor seen only this month is left out of the 12-month list", () => {
  const v = vendorsOf([{ d: "2026-12-03", a: 40, v: "New Shop", k: "x" }, { d: "2026-11-01", a: 10, v: "Old Shop", k: "x" }], monthsThrough("2026-12-05"));
  assert.deepEqual(v.map((r) => [r.name, r.count]), [["Old Shop", 1]]);
});
