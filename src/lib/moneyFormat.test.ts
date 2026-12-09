import { test } from "node:test";
import assert from "node:assert/strict";
import { centsSaved, cashState, fmtK, fmtSigned, freeToPlan, headerLine, investmentsToCheck, savedSpent, shortDate, taxRoomUnused, vsUsual, waterfallSteps } from "./moneyFormat.ts";
import type { MoneyFile } from "./moneyTypes.ts";

// Every figure here is invented.
const flow = { gross: 1000, taxes: 250, pretax_savings: 100, needs: 300, discretionary: 200, left: 150 };
const m = {
  v: 1, built_at: "2026-01-07T07:42:00", data_through: "2026-01-05", floor: 100, ceiling: 500, cash_now: 50,
  income: { take_monthly: 10, arrivals: [], match_january: 0 },
  year: { label: "Year", income_net: 1000, usual_spend: 500, saved_base: 300, rate_base: 0.3 },
  tax: { marginal_rate: 0.2, estimated_year: 0, room: [{ id: "a", label: "A", limit: 100, planned: 40, note: "" }, { id: "b", label: "B", limit: 10, planned: 20, note: "" }] },
  spend: { usual_year: 0, needs_12m: 0, lines: [] }, trends: [],
  top_line: { "3m": { with_lumps: flow, without_lumps: flow }, "12m": { with_lumps: flow, without_lumps: flow } },
  insights: [], bills: [],
  allocation: { classes: [{ name: "Stocks", value: 80 }, { name: "Bonds", value: 20 }], accounts: [{ id: "x", label: "Taxable", kind: "t", value: 1, cash_pct: 30 }, { id: "y", label: "IRA", kind: "i", value: 1, cash_pct: 2 }], cash_flag_pct: 10, drift_flag_pts: 5 },
  forecast: { months: [] }, balance_sheet: { now: {}, dec_this: {}, dec_next: {} }, businesses: [],
  plan: { version: 1, updated_at: "", target: 20, plans: [{ id: 1, name: "Trip", amt: 50, m: 2, on: true }, { id: 2, name: "Off", amt: 999, m: 3, on: false }], next_id: 3, names: ["A", "B"], ratings: {}, later: [0, 0], now: {}, budgets: {}, min_save: 10, lens: false, use: false, mix_targets: { Stocks: 70, Bonds: 30 }, deferral_pct: 0 },
} satisfies MoneyFile;

test("fmtK uses short dollar forms", () => {
  assert.equal(fmtK(850), "$850");
  assert.equal(fmtK(12_340), "$12.3k");
  assert.equal(fmtK(12_000), "$12k");
  assert.equal(fmtK(123_400), "$123k");
  assert.equal(fmtK(1_250_000), "$1.3M");
  assert.equal(fmtK(-2_500), "-$2.5k");
  assert.equal(fmtK(null), "–");
  assert.equal(fmtSigned(1500), "+$1.5k");
});

test("header line names the weekday and build time", () => {
  assert.equal(headerLine(m.data_through, m.built_at), "through Mon, built 07:42");
  assert.equal(shortDate("2026-01-05"), "Jan 5");
});

test("scorecard helpers", () => {
  assert.deepEqual(savedSpent(m), [50, 50]);   // from the two amounts, whatever unit rate_base is in
  assert.deepEqual(savedSpent({ ...m, year: { ...m.year, income_net: 200000, usual_spend: 197760, rate_base: 1.12 } }), [1, 99]);   // a 1.1 percent rate must not read as 110%
  assert.deepEqual(savedSpent({ ...m, year: { ...m.year, income_net: 0 } }), [0, 100]);
  // what is still due this month (the month-end bonus) is part of the year: 200k + 100k pay in, 197.76k + 8k out
  const withCur = { ...m, year: { ...m.year, label: "2026", income_net: 200000, usual_spend: 197760 }, current: { month: "2026-12", income_net: 100000, spend: 8000 } };
  assert.deepEqual(savedSpent(withCur), [31, 69]);
  assert.equal(freeToPlan(m), 1000 * 0.8 - 500 - 50);
  assert.equal(taxRoomUnused(m), 60);
  const inv = investmentsToCheck(m);
  assert.equal(inv.count, 3); // stocks and bonds 10 points off, one account heavy in cash
  assert.equal(cashState(m), "below");
});

test("waterfall steps down from gross", () => {
  const s = waterfallSteps(flow);
  assert.deepEqual(s.map((x) => x.from), [0, 750, 650, 350, 150, 0]);
  assert.equal(centsSaved(flow), 25);
});

test("health premiums step down like any other deduction and the steps still end at what is left", () => {
  const f = { gross: 1000, taxes: 250, pretax_savings: 100, health: 20, invest: 10, needs: 300, discretionary: 200, left: 140 };   // 1000-250-100-20-300-200 = 130, plus 10 reinvested = 140
  const s = waterfallSteps(f);
  assert.deepEqual(s.map((x) => x.key), ["gross", "taxes", "pretax_savings", "health", "needs", "discretionary", "left"]);
  assert.equal(s[s.length - 2].from, 130);
  assert.equal(centsSaved(f), 24);   // (100 + 140) / 1000
});

test("the desk's headline rate is used when present, and the mortgage principal is its own neutral step", () => {
  const f = { gross: 1000, taxes: 250, pretax_savings: 100, health: 20, needs: 300, discretionary: 200, left: 110, principal: 20, employer: 50, rate: 0.3333 };
  assert.equal(centsSaved(f), 33);   // the desk's figure (employer deposits in, principal out), not (pretax + left) / gross
  const s = waterfallSteps(f);
  assert.deepEqual(s.map((x) => x.key), ["gross", "taxes", "pretax_savings", "health", "needs", "discretionary", "principal", "left"]);
  assert.equal(s[s.length - 2].value, 20);
});

test("vsUsual flags 20 percent either way", () => {
  assert.deepEqual(vsUsual(130, 100), { state: "above", pct: 30 });
  assert.deepEqual(vsUsual(70, 100), { state: "below", pct: 30 });
  assert.equal(vsUsual(110, 100).state, "usual");
});

test("vsUsual follows the band it is given", () => {
  assert.deepEqual(vsUsual(125, 100), { state: "above", pct: 25 });                      // the default 20 percent band
  assert.deepEqual(vsUsual(125, 100, 30), { state: "usual", pct: 0 });
  assert.deepEqual(vsUsual(70, 100, 25), { state: "below", pct: 30 });
});

test("investmentsToCheck reads the plan's drift and idle-cash assumptions", () => {
  const n = (over: object) => investmentsToCheck({ ...m, plan: { ...m.plan, ...over } as typeof m.plan }).count;
  const base = n({});
  assert.ok(n({ drift_pts: 50, cash_pct: 100 }) < base);
});
