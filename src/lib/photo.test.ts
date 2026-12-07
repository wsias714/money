import { test } from "node:test";
import assert from "node:assert/strict";
import { fitSize } from "./photo.ts";

test("photos are scaled to a long side of 1600 and never enlarged", () => {
  assert.deepEqual(fitSize(4032, 3024), [1600, 1200]);
  assert.deepEqual(fitSize(3024, 4032), [1200, 1600]);
  assert.deepEqual(fitSize(800, 600), [800, 600]);
  assert.deepEqual(fitSize(0, 0), [1, 1]);
});
