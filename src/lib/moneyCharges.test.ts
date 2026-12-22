import test from "node:test";
import assert from "node:assert/strict";
import { deskMonth, groupByMonth, mixOf, monthsThrough, needCharges, seriesOf, vendorCharges, vendorsOf } from "./moneyCharges.ts";
import type { Charge, MoneyFile } from "./moneyTypes.ts";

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

test("mixOf splits the last 12 full months by ledger category and folds the tail into Other", () => {
  const months = monthsThrough("2026-12-06");
  const ch: Charge[] = [
    { d: "2026-11-02", a: 60, v: "Amazon", k: "needs", c: "Home Supplies" },
    { d: "2026-10-02", a: 20, v: "Amazon", k: "needs", c: "Home Supplies" },
    { d: "2026-09-02", a: 20, v: "Amazon", k: "needs", c: "Clothing" },
    { d: "2026-12-03", a: 500, v: "Amazon", k: "needs", c: "Gifts" },      // month so far: left out
    { d: "2025-10-01", a: 900, v: "Amazon", k: "needs", c: "Gifts" },      // older than 12 months: left out
    { d: "2026-08-02", a: 10, v: "Amazon", k: "needs" },
  ];
  const r = mixOf(ch, months);
  assert.deepEqual(r.map((x) => [x.name, x.total, x.count]), [["Home Supplies", 80, 2], ["Clothing", 20, 1], ["Uncategorized", 10, 1]]);
  assert.equal(Math.round(r[0].share * 100), 73);
  const folded = mixOf(ch, months, 2);
  assert.deepEqual(folded.map((x) => [x.name, x.total]), [["Home Supplies", 80], ["Other", 30]]);
  assert.deepEqual(mixOf([], months), []);
});

test("an Amazon order counts under what it was, not the ledger category", () => {
  const months = monthsThrough("2026-12-06");
  const ch: Charge[] = [
    { d: "2026-11-02", a: 50, v: "Amazon", k: "needs", c: "Home Supplies", m: "Pets" },
    { d: "2026-10-02", a: 30, v: "Amazon", k: "needs", c: "Home Supplies", m: "House" },
    { d: "2026-09-02", a: 20, v: "Amazon", k: "needs", c: "Home Supplies" },
  ];
  assert.deepEqual(mixOf(ch, months).map((x) => x.name), ["Pets", "House", "Home Supplies"]);
});

test("a refunded charge stays in the list with its mark, and a credit is not counted as a charge", async () => {
  const { amountText, chargeCount, refundNote } = await import("./moneyCharges.ts");
  const paid = { d: "2030-01-26", a: 0, r: 1657, rd: "2030-01-31", v: "Resort", k: "travel" };
  const credit = { d: "2030-01-30", a: -99, v: "Club", k: "travel" };
  assert.match(refundNote(paid), /\$1,657 refunded Jan 31/);
  assert.equal(amountText(credit), "+$99");
  assert.equal(chargeCount([paid, credit]), 1);
});

test("a payment only the savings statement has still shows on its vendor page", () => {
  const card = { d: "2026-11-05", a: 30, v: "Example Lender", k: "needs", i: "aaaaaaaaaa" };
  const m = { spend: { charges: [card] }, savings_review: { composition: { needs: [{ name: "Mortgage" }], rows: [
    { d: "2026-12-01", a: 500, v: "Example Lender", c: "Mortgage & Rent", s: "Mortgage" },
    { d: "2026-11-05", a: 30, v: "Example Lender", c: "Fees", s: "Mortgage", i: "aaaaaaaaaa" },
  ] } } } as unknown as MoneyFile;
  assert.deepEqual(vendorCharges(m, "Example Lender").map((c) => c.a), [500, 30]);   // the card charge once, the statement payment added
  assert.equal(needCharges(m).length, 2);
});

test("the month in progress follows the desk's last full month, not the newest bank row", () => {
  const f = (month: string | null, data_through: string) => ({ data_through, monthly: month ? [{ month }] : [] }) as unknown as MoneyFile;
  assert.equal(deskMonth(f("2026-12", "2026-12-31")), "2027-01");
  assert.equal(deskMonth(f("2026-11", "2026-12-21")), "2026-12");
  assert.equal(monthsThrough(deskMonth(f("2026-12", "2026-12-31")))[11], "2026-12");
  assert.equal(deskMonth(f(null, "2026-12-21")), "2026-12-21");
});
