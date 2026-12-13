import test from "node:test";
import assert from "node:assert/strict";
import { moneyWarnings } from "./moneyWarnings.ts";

const now = new Date("2026-12-12T12:00:00Z");

test("reports the desk problem first, then old figures and old transactions", () => {
  assert.deepEqual(moneyWarnings({
    fileProblem: "The desk cannot reach Dropbox.",
    builtAt: "2026-12-10T23:59:59Z",
    dataThrough: "2026-12-07",
  }, now), [
    "The desk cannot reach Dropbox.",
    "The desk has not updated these figures since Dec 10. Check that the computer is on and syncing.",
    "The newest transaction is 5 days old. A bank connection may need signing in again.",
  ]);
});

test("does not repeat the built-at warning when the desk problem already says it has not rebuilt", () => {
  assert.deepEqual(moneyWarnings({
    fileProblem: "The desk has not rebuilt the figures since 2026-12-10.",
    builtAt: "2026-12-10T00:00:00Z",
    dataThrough: "2026-12-12",
  }, now), ["The desk has not rebuilt the figures since 2026-12-10."]);
});

test("warns only after the age limits and ignores unreadable dates", () => {
  assert.deepEqual(moneyWarnings({ builtAt: "not a date", dataThrough: "not a date" }, now), []);
  assert.deepEqual(moneyWarnings({ builtAt: "2026-12-11T00:00:00Z", dataThrough: "2026-12-08" }, now), []);
});
