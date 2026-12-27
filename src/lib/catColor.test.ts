import { test } from "node:test";
import assert from "node:assert/strict";
import { catClass } from "./catColor.ts";

test("a category keeps its colour whatever its rank; Other is grey", () => {
  assert.equal(catClass("Clothing"), catClass("Clothing"));
  assert.notEqual(catClass("Clothing"), catClass("Groceries"));
  assert.equal(catClass("Other"), "kx");
  assert.match(catClass("Something new"), /^k([0-9]|1[01])$/);
});
