import { test } from "node:test";
import assert from "node:assert/strict";
import { ours, ownCache } from "./forget.ts";

test("forgetting the device takes every key these apps write and none of another app's", () => {
  for (const k of ["bm-money-outbox", "bm-outbox", "bm-recat", "bm-tax-steps", "bm-draft:q:1", "bm-adds", "money-plan-dismissed", "app-feedback-queue:money"]) assert.ok(ours(k), k);
  for (const k of ["gym:workouts", "gym-dbx-tokens", "berry:log", "ll-dbx-tokens", "practice.v1", "app-feedback-queue:workout", "app-feedback-email"]) assert.ok(!ours(k), k);
});

test("only this app's offline copy is cleared", () => {
  const scope = "https://example.github.io/money/";
  assert.ok(ownCache("workbox-precache-v2-" + scope, scope));
  for (const k of ["workbox-precache-v2-https://example.github.io/bench-mirror/", "berry-v10", "ncpt-shell-v1"]) assert.ok(!ownCache(k, scope), k);
});
