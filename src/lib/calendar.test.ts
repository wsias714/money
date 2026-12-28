import assert from "node:assert/strict";
import { test } from "node:test";
import { calendar, gridDays, level, paydays } from "./calendar.ts";
import { dueDay } from "./nextUp.ts";
import type { MoneyFile } from "./moneyTypes.ts";

// every figure and name here is made up
const file = (over: object = {}) => ({ recurring: [], bills: [], project_plans: [], tax: {}, ...over }) as unknown as MoneyFile;
const bill = (name: string, next: string, cadence = "monthly", last = "2026-11-02") => ({ name, next, cadence, last, amount: 100, per_month: 100 });

test("five whole weeks from the Sunday of this week", () => {
  const d = gridDays("2026-12-30");
  assert.deepEqual([d.length, d[0], d[34]], [35, "2026-12-27", "2027-01-30"]);
  assert.deepEqual([level(0), level(99), level(500), level(9000)], [0, 1, 2, 3]);
});

test("pay every two weeks is carried forward, a bonus does not set the amount, and a deposited payday is not shown twice", () => {
  const m = file({ savings_review: { money_in: { deposits: [{ name: "Employer", a: 0, rows: [{ d: "2026-12-11", a: 1000, v: "x" }, { d: "2026-12-24", a: 9000, v: "x" }, { d: "2026-12-24", a: 1100, v: "x" }] }] } } });
  assert.deepEqual(paydays(m, "2026-12-27", "2027-01-30").map((p) => [p.date, p.amount]), [["2027-01-08", 1050], ["2027-01-22", 1050]]);
  assert.deepEqual(paydays(m, "2026-12-24", "2027-01-08").map((p) => p.date), ["2027-01-08"]);
});

test("a monthly bill repeats inside the window, a weekly one each week, a month-only payment sits on the 15th", () => {
  const m = file({ recurring: [bill("Rent", "2026-12-28"), bill("Cleaner", "2027-01-22", "weekly")],
    project_plans: [{ id: "p", name: "Deck", status: "active", lines: [{ label: "balance", date: "2027-01", amount: 9, remaining: 9, in: false }, { label: "refund", date: "2027-01-05", amount: 4, remaining: 4, in: true }] }] });
  const c = calendar(m, "2026-12-27");
  assert.deepEqual([...c.byDay.keys()].sort(), ["2026-12-28", "2027-01-05", "2027-01-15", "2027-01-22", "2027-01-28", "2027-01-29"]);
  assert.deepEqual(c.byDay.get("2027-01-15")!.map((x) => [x.undated, x.open]), [[true, { k: "plan", id: "p" }]]);
  assert.deepEqual([c.out, c.in], [409, 4]);
});

test("past the 15th, a payment with no day sits a week ahead", () => {
  assert.deepEqual(["2027-01-14", "2027-01-15", "2027-01-16", "2027-02-03"].map((today) => dueDay("2027-01", today)), ["2027-01-15", "2027-01-15", "2027-01-23", "2027-02-10"]);
  assert.equal(dueDay("2027-01-02", "2027-01-20"), "2027-01-02");
});

test("a to-do and the plan line that pays it are one item, on the earlier date", () => {
  const m = file({ data_through: "2026-12-26", tax: { priorities: { year: 2026, as_of: "2026-12-26", rows: [{ id: "t", account: "Kid savings accounts", state: "do", due: "2026-12-31", move: 100 }] } },
    project_plans: [{ id: "p", name: "Kid savings accounts top-up", status: "active", lines: [{ label: "Send it", date: "2026-12-28", amount: 100, remaining: 100, in: false, keep: true }] }] });
  assert.deepEqual([...calendar(m, "2026-12-27").byDay].map(([d, l]) => [d, l.length]), [["2026-12-28", 1]]);
});

test("a to-do due after the calendar ends does not take its payment off it", () => {
  const m = file({ data_through: "2026-12-26", tax: { priorities: { year: 2026, as_of: "2026-12-26", rows: [{ id: "t", account: "Kid savings accounts", state: "later", due: "2027-04-15", move: 100 }] } },
    project_plans: [{ id: "p", name: "Kid savings accounts top-up", status: "active", lines: [{ label: "Send it", date: "2027-01", amount: 100, remaining: 100, in: false, keep: true }] }] });
  const c = calendar(m, "2026-12-27");
  assert.deepEqual([...c.byDay].map(([d, l]) => [d, l.map((x) => x.kind)]), [["2027-01-15", ["project"]]]);
});
