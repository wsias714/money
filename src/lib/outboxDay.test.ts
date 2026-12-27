import { test } from "node:test";
import assert from "node:assert/strict";
import { overlay, type OutItem } from "./outbox.ts";
import { moneyOwed } from "./inbox.ts";

test("money marked received on the evening of Dec 31 is dated by this device's day, not the UTC one", () => {
  const p = moneyOwed("a", "received", undefined, undefined, new Date(2026, 11, 31, 17)), waiting: OutItem = { p, at: 1000 };
  const owed = [{ id: "a", what: "refund", amount: 5, by: "2027-01-05", date: "2026-12-20", merchant: "Lumber Yard", got: "", from: "" }];
  assert.equal(overlay({ available: true, owed } as never, [waiting], () => undefined).owed![0].got, "2026-12-31");
});
