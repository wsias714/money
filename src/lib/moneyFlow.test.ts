import { test } from "node:test";
import assert from "node:assert/strict";
import type { MoneyFile } from "./moneyTypes.ts";
import { flowMonths, incomeOutlook, lineTotals, lumpyMonth, regularPay, spanIdx, sumFlow } from "./moneyFlow.ts";

// Made-up figures only. Four months: three regular, one with a bonus; two spending lines with a month each.
const row = (month: string, wages: number, ncpt: number, awt: number, taxes: number, spend: number, lump = false, paychecks = 2) =>
  ({ month, gross: wages + ncpt + awt, wages, ncpt, awt, taxes, spend, left: wages + ncpt + awt - taxes - spend, lump, paychecks });
const file = {
  data_through: "2026-12-06",
  monthly: [row("2026-08", 20000, 4000, 1000, 6000, 15000), row("2026-09", 20000, 4000, 1000, 6000, 16000), row("2026-10", 30000, 4000, 1000, 9000, 17000, true, 3), row("2026-11", 70000, 4000, 1000, 20000, 18000, true)],
  spend: { lines: [
    { key: "travel", name: "Travel", layer: "rich", series: [1000, 0, 2000, 500] },
    { key: "clothing", name: "Clothing", layer: "fun", series: [200, 300, 100, 400] },
    { key: "home", name: "Home", layer: "up", series: [800, 700, 900, 600] },
  ] },
  income: { arrivals: [
    { month: "2027-03", kind: "LTIP", gross: 65000, net: 48000 }, { month: "2027-12", kind: "Bonus", gross: 120000, net: 90000 }, { month: "2028-12", kind: "Bonus", gross: 126000, net: 93000 },
  ] },
} as unknown as MoneyFile;

test("regular pay is the median of the months that were not one-offs", () => assert.equal(regularPay(file), 20000));

test("a one-off month splits into regular pay and the extra above it; the pieces add back to the wages", () => {
  const rows = flowMonths(file);
  assert.deepEqual([rows[2].pay, rows[2].extra], [20000, 10000]);
  assert.deepEqual([rows[3].pay, rows[3].extra], [20000, 50000]);
  for (const r of rows) assert.equal(r.pay + r.extra + r.ncpt + r.awt, r.gross);
});

test("spending is the lines by layer plus the needs that are left, and adds back to the month's spend", () => {
  const rows = flowMonths(file);
  assert.deepEqual([rows[0].up, rows[0].rich, rows[0].fun, rows[0].needs], [800, 1000, 200, 13000]);
  for (const r of rows) assert.equal(Math.round((r.needs + r.up + r.rich + r.fun) * 100), Math.round(r.spend * 100));
});

test("a period is the newest n months or one tapped month; totals and line totals follow it", () => {
  const rows = flowMonths(file);
  assert.deepEqual(spanIdx(rows, 3), [1, 2, 3]);
  assert.deepEqual(spanIdx(rows, 12, "2026-10"), [2]);
  assert.equal(sumFlow(rows, spanIdx(rows, 12)).gross, rows.reduce((s, r) => s + r.gross, 0));
  const lt = lineTotals(file, rows, spanIdx(rows, 2));
  assert.deepEqual(lt.map((x) => [x.key, x.value]), [["home", 1500], ["travel", 2500], ["clothing", 500]].sort((a, b) => (b[1] as number) - (a[1] as number)));
});

test("a line series shorter than the months is read from the newest end", () => {
  const f = { ...file, spend: { lines: [{ key: "travel", name: "Travel", layer: "rich", series: [7, 9] }] } } as unknown as MoneyFile;
  const rows = flowMonths(f);
  assert.deepEqual(rows.map((r) => r.rich), [0, 0, 7, 9]);
});

test("the next twelve months: regular pay, third paychecks, the scheduled bonus and LTIP in the window, the businesses at their last 12 months", () => {
  const o = incomeOutlook(file);
  assert.deepEqual([o.from, o.to], ["2027-01", "2027-12"]);
  const by = Object.fromEntries(o.rows.map((r) => [r.key, r.value]));
  assert.equal(by.pay, 240000);
  assert.equal(by.third, 20000);   // 26 paydays against 24: two extra paychecks, one regular month's pay between them
  assert.equal(by.bonus, 120000);  // only the bonus inside the window; the 2028 one is outside
  assert.equal(by.ltip, 65000);
  assert.equal(by.ncpt, 16000);
  assert.equal(o.gross, o.rows.reduce((s, r) => s + r.value, 0));
});

test("a year-end distribution that dwarfs the other months is named; an even year is not", () => {
  const even = ["01", "02", "03", "04", "05"].map((m) => ({ month: `2026-${m}`, v: 300 }));
  assert.equal(lumpyMonth(even), null);
  assert.deepEqual(lumpyMonth([{ month: "2025-12", v: 20000 }, ...even]), { month: "2025-12", v: 20000 });
});
