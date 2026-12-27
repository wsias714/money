import { test } from "node:test";
import assert from "node:assert/strict";
import { projectBudget, projectRows, ruleGroups, ruleText } from "./moneyProjects.ts";
import type { ProjectPlan } from "./moneyTypes.ts";

const plan = (id: string, spend_key: string | undefined, paid: number, to: number): ProjectPlan => ({ id, project: "p", name: `Plan ${id}`, class: "travel", status: "active",
  spend_key, paid, received: 0, unscheduled: 0, updated_at: "", lines: [{ label: "x", date: "2027-01", amount: to, state: "estimate", remaining: to, late: false }] });

test("a plan joins the charges tagged to its key, with a running total per charge", () => {
  const links = { suggested: {}, linked: {}, targets: [{ key: "trip", label: "Trip 26", own: true }, { key: "leak", label: "Leak" }],
    spent: [{ key: "trip", label: "Trip 26", amount: 30, n: 2, rows: [{ date: "2026-12-20", merchant: "B", amount: 20 }, { date: "2026-12-01", merchant: "A", amount: 10 }] },
      { key: "leak", label: "Leak", amount: 0, n: 0, rows: [] }] };
  const rows = projectRows(links, [plan("a", "trip", 0, 100), plan("b", undefined, 5, 50)]);
  assert.deepEqual(rows.map((r) => [r.name, r.spent, r.toPay, r.own]), [["Plan a", 30, 100, true], ["Plan b", 5, 50, false]]);
  assert.deepEqual(rows[0].charges.map((c) => c.total), [30, 10]);
});

test("sheet rules are searched by every word and grouped by category", () => {
  const rules = [{ category: "Travel", match: "Air", from: "Card" }, { category: "Food", match: "Cafe", min: "5" }, { category: "Travel", match: "Rail" }];
  assert.deepEqual(ruleGroups(rules, "").map(([c, r]) => [c, r.length]), [["Food", 1], ["Travel", 2]]);
  assert.deepEqual(ruleGroups(rules, "travel card").map(([c, r]) => [c, r.length]), [["Travel", 1]]);
  assert.equal(ruleText(rules[1]), '"Cafe" · amount at least 5');
});

test("a project's budget: estimate or spent plus planned, what is left, the next payment", () => {
  const p = { ...plan("a", undefined, 40, 60), estimate: { likely: 120 } };
  const [row] = projectRows(undefined, [p]);
  assert.deepEqual(projectBudget(row), { budget: 120, paid: 40, planned: 60, extra: 0, left: 20, next: { label: "x", date: "2027-01", amount: 60, late: false } });
  assert.equal(projectBudget(projectRows(undefined, [plan("b", undefined, 40, 60)])[0])!.left, 0);
});
