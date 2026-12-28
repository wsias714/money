import { test } from "node:test";
import assert from "node:assert/strict";
import { nextUp, shortLabel } from "./nextUp.ts";
import type { MoneyFile } from "./moneyTypes.ts";

const file = (over: Record<string, unknown>) => ({ bills: [], recurring: [], project_plans: [], tax: {}, ...over }) as unknown as MoneyFile;
const row = (id: string, due: string, more: Record<string, unknown> = {}) => ({ id, account: id, state: "do", due, ...more });

test("to-dos: 30 days ahead, not finished, a tick from today stays for Undo", () => {
  const m = file({ tax: { priorities: { year: 2026, as_of: "2026-12-26", rows: [
    row("near", "2026-12-31"), row("far", "2027-04-15"), row("done", "2026-12-31", { state: "done" }),
    row("ticked-today", "2026-12-31", { sent: "2026-12-26" }), row("ticked-before", "2026-12-31", { sent: "2026-12-20" }),
  ] } } });
  assert.deepEqual(nextUp(m, "2026-12-26").map((x) => x.title), ["near", "ticked-today"]);
});

test("bills: only large ones paid less often than monthly, within 14 days", () => {
  const bill = (name: string, cadence: string, amount: number, next: string) => ({ name, cadence, amount, next, per_month: 1, last: next });
  const m = file({ recurring: [bill("monthly", "monthly", 3000, "2026-12-30"), bill("small", "yearly", 40, "2026-12-30"),
    bill("insurance", "yearly", 900, "2027-01-05"), bill("later", "yearly", 900, "2027-02-05"), bill("passed", "yearly", 900, "2026-12-01")] });
  assert.deepEqual(nextUp(m, "2026-12-26").map((x) => x.title), ["insurance"]);
});

test("plan payments: due soon or late, soonest first, money in left out", () => {
  const line = (label: string, date: string, more: Record<string, unknown> = {}) => ({ label, date, amount: 100, remaining: 100, in: false, late: false, ...more });
  const m = file({ bills: [{ date: "2027-01-04", name: "tax", amount: 5, kind: "tax" }], project_plans: [{ id: "p", name: "Deck", status: "active", lines: [
    line("second", "2027-01-02"), line("late", "2026-11-01", { late: true }), line("in", "2027-01-01", { in: true }), line("far", "2027-03-01"),
  ] }, { id: "q", name: "Idea", status: "idea", lines: [line("x", "2026-12-28")] }] });
  assert.deepEqual(nextUp(m, "2026-12-26").map((x) => x.title), ["Deck: late", "Deck: second", "tax"]);
});

test("a plan line's title drops its working notes", () => {
  assert.equal(shortLabel("Contractor balance (Acme; schedule not seen, $2.50 assumed)"), "Contractor balance");
  assert.equal(shortLabel("Send $5 a child by Mon 12-28 (cutoff 12-31, 5 PM Pacific)"), "Send $5 a child by Mon 12-28");
  assert.equal(shortLabel("Deposit; balance later"), "Deposit");
});

test("a payment dated by month counts as the 15th, then keeps a week ahead until a day is set", () => {
  const m = file({ project_plans: [{ id: "p", name: "Deck", status: "active", lines: [{ label: "balance", date: "2027-01", amount: 9, remaining: 9, in: false, late: false }] }] });
  for (const [day, date] of [["2026-12-10", ""], ["2027-01-01", "2027-01-15"], ["2027-01-15", "2027-01-15"], ["2027-01-16", "2027-01-23"], ["2027-03-01", "2027-03-08"]]) assert.equal(nextUp(m, day)[0]?.date ?? "", date, day);
});

test("a to-do and the plan line that pays it are one row, on the earlier date", () => {
  const m = file({ data_through: "2026-12-26", tax: { priorities: { year: 2026, as_of: "2026-12-26", rows: [row("t", "2026-12-31", { account: "Kid savings accounts", move: 100 })] } },
    project_plans: [{ id: "p", name: "Kid savings accounts top-up", status: "active", lines: [{ label: "Send it", date: "2026-12-28", amount: 100, remaining: 100, in: false, late: false, keep: true }] }] });
  assert.deepEqual(nextUp(m, "2026-12-26").map((x) => [x.k, x.date]), [["todo", "2026-12-28"]]);
});
