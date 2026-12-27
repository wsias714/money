import test from "node:test";
import assert from "node:assert/strict";
import { planDelta, yearEndLabel, yearEndNear, yearEnds } from "./moneyNetWorth.ts";
import type { MoneyFile, PlanState } from "./moneyTypes.ts";

const path = (n: number): string[] => Array.from({ length: n }, (_, i) => `${2027 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`);

test("the year end is December of that year and never runs past the forecast", () => {
  const p = path(120);
  assert.equal(p[yearEndNear(p, 1)!], "2027-12");
  assert.equal(p[yearEndNear(p, 10)!], "2036-12");
  assert.equal(yearEndNear(path(30), 10), null);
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
  const p = path(121).slice(1);
  assert.equal(p[0], "2027-02");
  assert.deepEqual([1, 2, 5].map((y) => p[yearEndNear(p, y)!]), ["2027-12", "2028-12", "2031-12"]);
  assert.equal(yearEnds(p).length, 10);
  const aug = path(127).slice(7);
  assert.equal(yearEndLabel(aug[yearEndNear(aug, 1)!]), "Dec 2028");
  assert.deepEqual([yearEndLabel("2029-06"), yearEndLabel(undefined)], ["Jun 29", ""]);   // not a December: named as it is
});
