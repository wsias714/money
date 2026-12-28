import assert from "node:assert/strict";
import { test } from "node:test";
import { withBillStops } from "./billStops.ts";
import { moneyBillStop } from "./inbox.ts";
import type { MoneyFile } from "./moneyTypes.ts";

// every figure and name here is made up
const bill = (name: string, amount: number, over: object = {}) => ({ name, amount, cadence: "monthly", last: "2026-12-01", next: "2027-01-01", per_month: amount, ...over });
const file = (recurring: object[], recurring_stopped: object[] = []) => ({ recurring, recurring_stopped }) as unknown as MoneyFile;
const item = (stopped: boolean, amount = 20, failed?: "refused") => ({ p: moneyBillStop("Box", amount, stopped, new Date("2026-12-27T12:00:00"), "i"), at: 1, failed });
const names = (m: MoneyFile) => [m.recurring!.map((b) => b.name), m.recurring_stopped!.map((b) => b.cancelled ?? "")];

test("cancelled moves to the stopped list at once, and taking it back returns it", () => {
  const m = file([bill("Box", 20), bill("Gym", 40)]);
  assert.deepEqual(names(withBillStops(m, [item(true)])), [["Gym"], ["2026-12-27"]]);
  assert.deepEqual(names(withBillStops(m, [item(true), item(false)])), [["Gym", "Box"], []]);
});

test("another price, a refused edit, and a file that already says so change nothing", () => {
  const m = file([bill("Box", 99)]);
  assert.equal(withBillStops(m, [item(true)]), m);
  assert.equal(withBillStops(file([bill("Box", 20)]), [item(true, 20, "refused")]).recurring!.length, 1);
  const done = file([], [bill("Box", 20, { cancelled: "2026-12-27" })]);
  assert.equal(withBillStops(done, [item(true)]), done);
});

test("a charge after the day it was cancelled keeps the bill listed", () => {
  const m = file([bill("Box", 20, { after_cancel: true, last: "2027-01-02" })]);
  assert.equal(withBillStops(m, [item(true)]), m);
});
