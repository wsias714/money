import test from "node:test";
import assert from "node:assert/strict";
import { groupsOf, planDelta, yearEnds, yearIndex, yearLabel } from "./moneyNetWorth.ts";
import type { BalanceLine, MoneyFile, NetWorthPath, PlanState } from "./moneyTypes.ts";

const L = (line: string, group: string, side: "asset" | "debt", value: number): BalanceLine => ({ line, group, side, value, basis: "x", as_of: "2026-12-06", stale: false });
const path = (n: number): NetWorthPath => ({ hist_months: [], hist: [], months: Array.from({ length: n }, (_, i) => `${2027 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`), start: 0, base_groups: {}, scenarios: [] });

test("groupsOf totals each group in the order the lines come and keeps assets and debts apart", () => {
  const g = groupsOf([L("Checking", "Cash", "asset", 100.5), L("Savings", "Cash", "asset", 20), L("Home", "Real estate", "asset", 900), L("Loan", "Mortgages", "debt", 400)]);
  assert.deepEqual(g.map((x) => [x.name, x.side, x.now, x.lines.length]), [["Cash", "asset", 120.5, 2], ["Real estate", "asset", 900, 1], ["Mortgages", "debt", 400, 1]]);
});

test("the year index is December of that year and never runs past the forecast", () => {
  const p = path(120);
  assert.equal(yearIndex(p, 1), 11);
  assert.equal(p.months[yearIndex(p, 1)], "2027-12");
  assert.equal(yearLabel(p, 10), "Dec 2036");
  assert.equal(yearIndex(path(30), 10), 29);
});

test("with no plans nothing comes off the forecast, and money a plan spends is not given back after the plan months", () => {
  const m = { floor: 5000, forecast: { months: [{ month: "2027-11", cash: 10000, net_worth: 100000, invested: null, net_flow: 0 }, { month: "2027-12", cash: 10000, net_worth: 100000, invested: null, net_flow: 0 }] },
    income: { arrivals: [], take_monthly: 0, match_january: 0 }, current: { month: "2027-11", income_net: 0, spend: 0, lump_net: 0 }, monthly: [], year: { label: "2027" } } as unknown as MoneyFile;
  const none = { plans: [], budgets: {}, target: 25, now: {}, deferral_pct: 0 } as unknown as PlanState;
  assert.deepEqual(planDelta(m, none, ["2027-11", "2028-06"]), [0, 0]);
  const some = { ...none, plans: [{ id: 1, name: "Trip", amt: 3000, m: 1, on: true, ym: "2027-12" }] } as unknown as PlanState;
  const d = planDelta(m, some, ["2027-11", "2027-12", "2029-01"]);
  assert.equal(d[0], 0);
  assert.equal(d[1], 3000);
  assert.equal(d[2], 3000);
});

test("a forecast that starts in February still reads Decembers, not Januaries", () => {
  const p = { ...path(120), months: path(121).months.slice(1) };
  assert.equal(p.months[0], "2027-02");
  assert.deepEqual([1, 2, 5, 10].map((y) => p.months[yearIndex(p, y)]), ["2027-12", "2028-12", "2031-12", "2036-12"]);
  assert.deepEqual([yearLabel(p, 1), yearLabel(p, 10)], ["Dec 2027", "Dec 2036"]);
  assert.equal(yearEnds(p.months).length, 10);
  const aug = { ...path(120), months: path(127).months.slice(7) };
  assert.equal(yearLabel(aug, 1), "Dec 2028");
  assert.equal(yearLabel(path(30), 10), "Jun 29");   // too short for ten years: the last month, named as it is
});
