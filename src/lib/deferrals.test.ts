import { test } from "node:test";
import assert from "node:assert/strict";
import { cashLeft, daysLeft, dueWords, groups, lowPoint } from "./deferrals.ts";
import { simulate } from "./moneyEngine.ts";

test("days left counts calendar days across a new year", () => {
  assert.equal(daysLeft("2026-12-31", "2026-12-24"), 7);
  assert.equal(daysLeft("2027-04-15", "2026-12-31"), 105);
  assert.equal(dueWords("2026-12-31", "2026-12-31"), "due today");
  assert.equal(dueWords("2026-12-31", "2027-01-01"), "passed");
});

test("open rows group by deadline in the desk's order; done rows are apart", () => {
  const row = (id: string, state: "do" | "later" | "done", due: string) => ({ id, account: id, state, due });
  const g = groups({ year: 2026, as_of: "2026-12-24", rows: [row("ira", "later", "2027-04-15"), row("kid", "do", "2026-12-31"), row("k", "done", "2026-12-31"), row("gift", "do", "2026-12-31")] });
  assert.deepEqual(g.open.map(([d, r]) => [d, r.map((x) => x.id)]), [["2026-12-31", ["kid", "gift"]], ["2027-04-15", ["ira"]]]);
  assert.deepEqual(g.done.map((x) => x.id), ["k"]);
});

test("cash left is what is in hand, less what stays, less what goes in", () => {
  assert.equal(cashLeft({ have: [{ label: "a", amount: 100 }], hold: [{ label: "b", amount: 30 }], put: [{ label: "c", amount: 50 }] }), 20);
});

test("the low point is the smallest month-end cash", () => {
  assert.equal(lowPoint([{ month: "2027-01", cash: 9 }, { month: "2027-02", cash: 4 }])?.month, "2027-02");
  assert.equal(lowPoint([]), null);
});

test("a transfer to an own account leaves cash, not net worth", () => {
  const line = (amount: number, keep?: boolean) => ({ label: "x", date: "2027-02", amount, in: false, state: "estimate" as const, remaining: amount, late: false, keep });
  const m = { floor: 0, forecast: { months: [{ month: "2027-01", cash: 100, net_worth: 1000 }, { month: "2027-02", cash: 100, net_worth: 1000 }] },
    project_plans: [{ id: "p", status: "active", lines: [line(30, true), line(5)] }] } as unknown as Parameters<typeof simulate>[0];
  const rows = simulate(m, { plans: [], budgets: {}, use: false } as unknown as Parameters<typeof simulate>[1]);
  assert.deepEqual([rows[1].cash, rows[1].net_worth], [65, 995]);
});
