import assert from "node:assert/strict";
import test from "node:test";
import { asAmount, filterCharges, isFiltered, NO_FILTER, totals } from "./chargeSearch.ts";

const rows = [
  { merchant: "Corner Market", category: "Groceries", bucket: "Personal", amount: -45.2 },
  { merchant: "Store 45", category: "Home", bucket: "Personal", amount: -300 },
  { merchant: "Transfer In", category: "Rents", bucket: "AWT", amount: 1250 },
  { merchant: "Unknown", category: "Other", bucket: "Personal", amount: null },
];
const names = (f: Partial<typeof NO_FILTER>) => filterCharges(rows, { ...NO_FILTER, ...f }).map((r) => r.merchant);

test("a typed number matches the amount or the text", () => {
  assert.deepEqual(names({ q: "45" }), ["Corner Market", "Store 45"]);
  assert.deepEqual(names({ q: "$45.20" }), ["Corner Market"]);
  assert.deepEqual(names({ q: "1,250" }), ["Transfer In"]);
});

test("direction, range, account and category combine", () => {
  assert.deepEqual(names({ flow: "in" }), ["Transfer In"]);
  assert.deepEqual(names({ flow: "out", min: "100" }), ["Store 45"]);
  assert.deepEqual(names({ max: "50" }), ["Corner Market"]);
  assert.deepEqual(names({ bucket: "Personal", category: "Home" }), ["Store 45"]);
});

test("totals, and knowing when anything is filtered", () => {
  assert.deepEqual(totals(rows), { out: 345.2, in: 1250 });
  assert.equal(isFiltered(NO_FILTER), false);
  assert.equal(isFiltered({ ...NO_FILTER, min: "abc" }), false);
  assert.equal(isFiltered({ ...NO_FILTER, flow: "out" }), true);
  assert.equal(asAmount("7-11"), null);
});

test("transfers are listed only under their own choice", () => {
  const rows = [{ merchant: "Card payment", category: "Transfer", bucket: "Personal", amount: -5 }, { merchant: "Shop", category: "Groceries", bucket: "Personal", amount: -4 }];
  assert.deepEqual(filterCharges(rows, NO_FILTER).map((r) => r.merchant), ["Shop"]);
  assert.deepEqual(filterCharges(rows, { ...NO_FILTER, flow: "xfer" }).map((r) => r.merchant), ["Card payment"]);
});
