import test from "node:test";
import assert from "node:assert/strict";
import { reviewCategory, reviewItems, reviewKey, reviewWhy } from "./review.ts";
import type { Money } from "./snapshot.ts";

const item = (over: Partial<NonNullable<Money["today"]>[number]> = {}) => ({
  kind: "new", label: "New merchant", date: "2026-12-15", merchant: "Example Supply Co.", amount: -186.4, bucket: "Personal", usual: null, first_seen: "2026-12-15", ...over,
});

test("items marked Looks fine are filtered out, the rest stay", () => {
  const a = item(), b = item({ merchant: "Other Shop" });
  const data = { available: true, today: [a, b] } as Money;
  assert.deepEqual(reviewItems(data, [reviewKey(a)]), [b]);
  assert.deepEqual(reviewItems(undefined, []), []);
});

test("normal merchant validation hides later charges from desk and local state", () => {
  const first = item({ date: "2026-12-15", merchant: "Example Supply Co.", amount: -80 });
  const later = item({ date: "2026-12-20", merchant: "EXAMPLE SUPPLY CO. 9982", amount: -84 });
  assert.deepEqual(reviewItems({ available: true, today: [first, later] } as Money, []), [first, later]);
  assert.deepEqual(reviewItems({ available: true, today: [first, later], normal_merchants: ["example supply co"] } as Money, []), []);
  assert.deepEqual(reviewItems({ available: true, today: [first, later] } as Money, ["example supply co"]), []);
});

test("the explanation names a first sighting and an unusual amount", () => {
  assert.equal(reviewWhy(item()), "First time seen. In Personal.");
  assert.equal(reviewWhy(item({ first_seen: "2026-01-01", amount: -1240, usual: 560 })), "2.2x its usual $560. In Personal.");
  assert.equal(reviewWhy(item({ first_seen: "2026-01-01", amount: -50, usual: 48 })), "Usually $48. In Personal.");
});

test("a card shows the category, not the Needs/Special group; a rental row shows its type and property", () => {
  assert.equal(reviewCategory(item({ category: "Clothing", sub_category: "Special" })), "Clothing");
  assert.equal(reviewCategory(item({ bucket: "AWT", category: "12 Example St", sub_category: "Property Tax" })), "Property Tax · 12 Example St");
});
