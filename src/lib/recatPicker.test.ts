import { test } from "node:test";
import assert from "node:assert/strict";
import { byLatest, likely } from "./recatPicker.ts";

const offered = ["Clothing", "Groceries", "Home Supplies", "Pets", "Restaurants"];
const past = (merchant: string, category: string) => ({ merchant, category });

test("likely: this store's history first, then the most used, never the current one or one not offered", () => {
  const rows = [past("Corner Market 12", "Groceries"), past("Corner Market 9", "Pets"), past("Corner Market 3", "Pets"),
    past("Elsewhere", "Restaurants"), past("Elsewhere", "Restaurants"), past("Elsewhere", "Restaurants"), past("Elsewhere", "Not offered"), past("Shoe Place", "Clothing")];
  assert.deepEqual(likely(offered, "Home Supplies", "Corner Market 44", rows), ["Pets", "Groceries", "Restaurants"]);
  assert.deepEqual(likely(offered, "Pets", "Corner Market 44", rows), ["Groceries", "Restaurants", "Clothing"]);
  assert.deepEqual(likely(offered, "Pets", "Corner Market", []), []);
});

test("byLatest: the project charged most recently comes first", () => {
  const spent = [{ key: "a", rows: [{ date: "2026-01-05" }] }, { key: "b", rows: [{ date: "2026-12-01" }, { date: "2025-01-01" }] }];
  assert.deepEqual(byLatest(["a", "c", "b", "d"], spent), ["b", "a", "c", "d"]);
});
