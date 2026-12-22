import test from "node:test";
import assert from "node:assert/strict";
import { withAwtCategories } from "./awtCategory.ts";
import { reviewCategory } from "./review.ts";
import type { Money } from "./snapshot.ts";
import type { MoneyFile } from "./moneyTypes.ts";

const row = (id: string, date: string, amount: number, category: string, bucket = "AWT") => ({ id, date, merchant: "Shop", amount, bucket, category });
const file = { rental_books: { years: [{ year: 2030, categories: {
  Rents: { amount: 100, rows: [{ d: "2030-01-02", v: "Rent received", a: 100 }] },
  Repairs: { amount: 40, rows: [{ d: "2030-01-05", v: "Plumber", a: 40 }, { d: "2030-01-09", v: "Plumber", a: 7 }] },
  Supplies: { amount: 7, rows: [{ d: "2030-01-09", v: "Hardware", a: 7 }] },
  "Mortgage interest": { amount: 30, rows: [{ d: "2030-01-03", v: "Bank", a: 50 }] },
} }] } } as unknown as MoneyFile;
const data = { available: true, choices: { AWT: ["AWT Income", "AWT Property", "HOA dues", "Mortgage", "Rents", "Repairs", "Supplies"], Personal: ["Food"] },
  recent: [row("a", "2030-01-02", 100, "Property"), row("b", "2030-01-05", -40, "Property"), row("c", "2030-01-05", -40, "HOA dues"), row("d", "2030-01-03", -50, "Property"),
    row("e", "2030-01-09", -7, "Property"), row("f", "2030-01-05", -40, "Food", "Personal"), row("g", "2030-02-01", -1, "Property")],
  today: [{ kind: "new_merchant", label: "New", date: "2030-01-05", merchant: "Plumber", amount: -40, bucket: "AWT", category: "Property", sub_category: "AWT Property", usual: null, first_seen: "" }],
} as unknown as Money;

test("the picker offers only real rental lines", () => {
  assert.deepEqual(withAwtCategories(data, file).choices, { AWT: ["HOA dues", "Mortgage", "Rents", "Repairs", "Supplies"], Personal: ["Food"] });
});

test("rental rows are named by their books line; a picked category, an unclear match and other buckets are left alone", () => {
  assert.deepEqual(withAwtCategories(data, file).recent!.map((r) => r.category), ["Rents", "Repairs", "HOA dues", "Mortgage", "Property", "Food", "Property"]);
});

test("a review card shows the line once", () => {
  assert.equal(reviewCategory(withAwtCategories(data, file).today![0]), "Repairs");
});

test("an older desk that offers only the headings changes nothing", () => {
  const old = { ...data, choices: { AWT: ["AWT Income", "AWT Property"] } } as Money;
  assert.equal(withAwtCategories(old, file), old);
});
