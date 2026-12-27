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

test("a weekly bill counts every time it leaves before the month is out", () => {
  const weekly = { ...bill("Lessons", "2026-12-25", "2027-01-01"), cadence: "weekly" };
  const at = (today: string, b: object = weekly) => billsByDate({ recurring: [b], bills: [], spend: { charges: [] } } as never, today);
  assert.deepEqual(at("2027-01-01").due.map((d) => d.date), ["2027-01-01", "2027-01-08", "2027-01-15", "2027-01-22", "2027-01-29"]);
  assert.equal(at("2027-01-01").leftThisMonth, 500);
  assert.equal(at("2027-01-15", { ...weekly, next: "2027-01-15", cadence: "biweekly" }).leftThisMonth, 200);
  assert.deepEqual(at("2026-12-31").due.map((d) => d.date), ["2027-01-01"]);                                    // next month's are not listed early
  assert.deepEqual(at("2027-02-01", weekly).due.map((d) => d.slot), ["missing"]);                               // long overdue: one line, not a month of them
});
