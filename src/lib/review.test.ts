import test from "node:test";
import assert from "node:assert/strict";
import { addCleared, clearing, dropCleared, reviewCards, reviewCategory, reviewItems, reviewWhy, settledBy } from "./review.ts";
import type { Cleared, Today } from "./review.ts";
import type { Money } from "./snapshot.ts";

const NONE: Cleared = { merchants: [], items: [] };
const item = (over: Partial<Today> = {}): Today => ({
  kind: "new_merchant", label: "New merchant", date: "2026-12-15", merchant: "Example Supply Co.", amount: -186.4, bucket: "Personal", usual: null, first_seen: "2026-12-15", ...over,
});
const file = (today: Today[], normal_merchants?: string[]) => ({ available: true, today, normal_merchants }) as Money;

test("items marked Looks fine are filtered out, the rest stay", () => {
  const a = item(), b = item({ merchant: "Other Shop" });
  assert.deepEqual(reviewItems(file([a, b]), clearing([a])), [b]);
  assert.deepEqual(reviewItems(undefined, NONE), []);
});

test("a merchant marked fine hides its later new and large charges, from this phone or the desk", () => {
  const first = item({ amount: -80 }), later = item({ kind: "large", date: "2026-12-20", merchant: "EXAMPLE SUPPLY CO. 9982", amount: -84 });
  assert.equal(reviewItems(file([first, later]), NONE).length, 2);
  assert.deepEqual(reviewItems(file([first, later], ["example supply co"]), NONE), []);
  assert.deepEqual(reviewItems(file([first, later]), clearing([first])), []);
});

test("a merchant marked fine still warns on a duplicate, a price rise and a fee", () => {
  const warns = ["duplicate", "price_up", "fee"].map((kind, n) => item({ kind, id: `w${n}` }));
  assert.deepEqual(reviewItems(file([item(), ...warns], ["example supply co"]), NONE), warns);
});

test("Looks fine on a warning clears that one item and marks no merchant", () => {
  const one = item({ kind: "price_up", id: "p1", usual: 10 }), next = item({ kind: "price_up", id: "p2", usual: 12, date: "2026-12-28" });
  const c = clearing([one]);
  assert.deepEqual(c.merchants, []);
  assert.deepEqual(reviewItems(file([one, next]), c), [next]);
});

test("All look fine clears every card, and later warnings still come through", () => {
  const list = [item({ id: "a" }), item({ id: "a", kind: "large" }), item({ id: "b", merchant: "Other Shop", kind: "fee" })];
  const c = clearing(list);
  assert.deepEqual(c.merchants, ["example supply co"]);
  assert.deepEqual(reviewItems(file(list), c), []);
  const later = [item({ id: "z", kind: "duplicate" }), item({ id: "y", merchant: "Other Shop", kind: "fee" })];
  assert.deepEqual(reviewItems(file(later), c), later);
  const before: Cleared = { merchants: ["kept shop"], items: ["fee|old"] };
  assert.deepEqual(dropCleared(addCleared(before, c), c), before);   // one Undo puts them all back
});

test("a merchant with no usable name is cleared charge by charge", () => {
  const a = item({ merchant: "12345", id: "n1" }), b = item({ merchant: "67890", id: "n2" });
  assert.deepEqual(clearing([a]).merchants, []);
  assert.deepEqual(reviewItems(file([a, b]), clearing([a])), [b]);
});

test("one card per charge with every label, charges with a warning first", () => {
  const cards = reviewCards([item({ id: "a" }), item({ id: "a", kind: "large", label: "Large charge" }), item({ id: "b" }), item({ id: "b", kind: "fee", label: "Fee" })]);
  assert.deepEqual(cards.map((c) => [c.key, c.warning, c.items.map((t) => t.kind)]), [["b", true, ["fee", "new_merchant"]], ["a", false, ["new_merchant", "large"]]]);
  assert.equal(reviewCards([item(), item({ kind: "large" }), item({ amount: -5 })]).length, 2);   // no id: the same merchant, day and amount
});

test("acting on a charge settles its flags and its merchant's, never another charge's warning", () => {
  const mine = item({ id: "a", kind: "duplicate" }), other = item({ id: "b", kind: "duplicate" }), fresh = item({ id: "b" });
  assert.deepEqual(settledBy([mine, other, fresh], "a", "Example Supply Co."), [mine, fresh]);
});

test("the explanation says only what the labels do not", () => {
  assert.equal(reviewWhy([item()]), "");
  assert.equal(reviewWhy([item({ kind: "large", amount: -1240, usual: 560 })]), "2.2x its usual $560");
  assert.equal(reviewWhy([item({ kind: "price_up", amount: -50, usual: 44 })]), "usually $44");
  assert.equal(reviewWhy([item({ kind: "duplicate" })]), "same amount twice within 3 days");
});

test("a card shows the category, not the Needs/Special group; a rental row shows its type and property", () => {
  assert.equal(reviewCategory(item({ category: "Clothing", sub_category: "Special" })), "Clothing");
  assert.equal(reviewCategory(item({ bucket: "AWT", category: "12 Example St", sub_category: "Property Tax" })), "Property Tax · 12 Example St");
});
