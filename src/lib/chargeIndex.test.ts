import test from "node:test";
import assert from "node:assert/strict";
import { chargeIndex, findCharge } from "./chargeIndex.ts";
import type { MoneyFile } from "./moneyTypes.ts";
import type { Money } from "./snapshot.ts";

const file = { spend: { lines: [], charges: [
  { d: "2026-05-04", a: 20, v: "Example Cafe", k: "dining", i: "aaaaaaaaaa", b: "Personal", c: "Dining" },
  { d: "2026-05-04", a: 9, v: "Twin Shop", k: "needs", i: "bbbbbbbbbb", b: "Personal", c: "Shopping" },
  { d: "2026-05-04", a: 9, v: "Twin Shop", k: "needs", i: "cccccccccc", b: "Personal", c: "Shopping" },
] } } as unknown as MoneyFile;
const data = { available: true, recent: [
  { id: "aaaaaaaaaa", date: "2026-05-04", merchant: "EXAMPLE CAFE 0042", amount: -20, bucket: "Personal", category: "Restaurants" },
  { id: "dddddddddd", date: "2026-05-02", merchant: "Sample Employer", amount: 100, bucket: "Personal", category: "Income" },
] } as Money;
const ix = chargeIndex(file, data);

test("an id finds the charge, with Activity's newer category", () => {
  const c = findCharge(ix, { d: "2026-05-04", a: 12, v: "Example Cafe", i: "aaaaaaaaaa" });   // a split row: part of the amount
  assert.equal(c?.a, 20);
  assert.equal(c?.c, "Restaurants");
});

test("without an id a row matches only when one charge fits", () => {
  assert.equal(findCharge(ix, { d: "2026-05-04", a: 20, v: "Example Cafe" })?.i, "aaaaaaaaaa");
  assert.equal(findCharge(ix, { d: "2026-05-04", a: 9, v: "Twin Shop" }), null);
  assert.equal(findCharge(ix, { d: "2026-05-04", a: 12, v: "Example Cafe" }), null);
  assert.equal(findCharge(ix, { d: "2026-05-04", a: 3, v: "Monthly share and adjustments" }), null);
});

test("a deposit is found from Activity with money in as a negative amount", () => {
  assert.equal(findCharge(ix, { d: "2026-05-02", a: -100, v: "Sample Employer" })?.i, "dddddddddd");
});

test("an id that is not in the charge list opens from the row itself, category unknown", () => {
  const old = { d: "2025-01-04", a: 7, v: "Old Shop", i: "eeeeeeeeee" };
  assert.deepEqual(findCharge(ix, old), { ...old, k: "", b: "", c: "" });
  assert.equal(findCharge(ix, { ...old, bucket: "AWT" })?.b, "AWT");
});
