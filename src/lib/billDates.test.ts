import { test } from "node:test";
import assert from "node:assert/strict";
import { billsByDate } from "./billDates.ts";

const bill = (name: string, last: string, next: string, amount = 100, avg = amount) => ({ name, last, next, amount, avg, cadence: "monthly", per_month: amount, kind: "Home" });
const m = {
  recurring: [bill("Water", "2026-11-22", "2026-12-22"), bill("Power", "2026-11-28", "2026-12-28", 142), bill("Gym", "2026-12-02", "2027-01-02", 50, 30), bill("Cover", "2026-01-05", "2027-03-01")],
  bills: [{ date: "2026-12-31", name: "Fee", amount: 70, kind: "Home" }, { date: "2026-12-01", name: "Past", amount: 9, kind: "tax" }],
  spend: { charges: [{ d: "2026-12-02", v: "Gym", a: 50, k: "" }] },
} as never;

test("bills by date: the missing one, this week, next month, later; paid this month with a higher one marked", () => {
  const r = billsByDate(m, "2026-12-27");
  assert.deepEqual(r.due.map((d) => [d.name, d.slot]), [["Water", "missing"], ["Power", "week"], ["Fee", "week"], ["Gym", "week"], ["Cover", "later"]]);
  assert.deepEqual(r.paid.map((p) => [p.name, p.higher]), [["Gym", 20]]);
  assert.equal(r.leftThisMonth, 212);
});
