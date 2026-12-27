import { test } from "node:test";
import assert from "node:assert/strict";
import { everyCharge } from "./allCharges.ts";
import { filterCharges, NO_FILTER } from "./chargeSearch.ts";

const data = { recent: [{ id: "a", date: "2026-12-20", merchant: "Corner Market, Springfield, CA", amount: -48.2, bucket: "Personal", category: "Groceries" }],
  links: { targets: [{ key: "p", label: "Deck" }], linked: { b: "p" }, notes: { b: "stain" }, suggested: {}, spent: [] } } as never;
const old = (d: string, v: string, a: number) => ({ d, v, a });
const m = { spend: { charges: [{ i: "a", d: "2026-12-20", v: "Corner Market, Springfield, CA", a: 48.2, k: "" }, { i: "b", d: "2026-01-03", v: "Lumber Yard", a: 90, k: "", c: "Home Supplies" }] },
  savings_review: { composition: { months: { prior: [{ from: "2025-07-01", to: "2025-07-31", rows: [{ name: "Home", a: 0, rows: [old("2025-07-04", "Lumber Yard", 12), old("2025-07-04", "Monthly share and adjustments", 5)] }] }],
    current: [{ from: "2026-12-01", to: "2026-12-20", rows: [{ name: "Food", a: 0, rows: [old("2026-12-20", "Corner Market", 48.2)] }] }] } } } } as never;

test("every charge once, newest first, with older months filling in before the desk's list", () => {
  assert.deepEqual(everyCharge(m, data).map((c) => [c.date, c.amount]), [["2026-12-20", -48.2], ["2026-01-03", -90], ["2025-07-04", -12]]);
});

test("one search finds by project, note, month, category and amount", () => {
  const all = everyCharge(m, data), find = (q: string) => filterCharges(all, { ...NO_FILTER, q }).length;
  assert.equal(find("deck"), 1);
  assert.equal(find("stain"), 1);
  assert.equal(find("july 2025"), 1);
  assert.equal(find("groceries"), 1);
  assert.equal(find("48.20"), 1);
  assert.equal(find("lumber"), 2);
});
