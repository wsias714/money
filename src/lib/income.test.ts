import assert from "node:assert/strict";
import { test } from "node:test";
import { adjKey, withIncome } from "./income.ts";
import type { MoneyFile, PlanState } from "./moneyTypes.ts";

// every figure here is made up
const year = (label: string) => ({ label, income_net: 1000, usual_spend: 600, saved_base: 400, rate_base: 0.4, comp_regular: 1500,
  parts: { salary: 1200, bonus: 100, ltip: 100, ncpt: 100, awt: 0, invest: 0, employer: 0, taxes: 500, health: 0, ncpt_source: "plan" } });
const months = ["2027-01", "2027-02", "2027-03"].map((month) => ({ month, cash: 100, net_worth: 1000, net_flow: 0 }));
const file = () => ({ year: year("2027"), tax: { marginal_rate: 0.5 }, current: { month: "2026-12" }, forecast: { months }, income: { arrivals: [{ month: "2027-03", kind: "LTIP", gross: 100, net: 50 }] } }) as unknown as MoneyFile;
const plan = (over: object) => over as unknown as PlanState;

test("nothing of his own leaves the file as it is", () => {
  const m = file();
  assert.equal(withIncome(m, plan({})), m);
  assert.equal(withIncome(m, plan({ income_adj: { [adjKey("2027", "ncpt")]: 100 }, gifts: [{ name: "x", amt: 9, ym: "2027-02", on: false }] })), m);
});

test("a changed figure moves the year and the cash by its after-tax difference, on its month", () => {
  const got = withIncome(file(), plan({ income_adj: { "2027.ncpt": 1300, "2027.ltip": 140 } }));
  assert.deepEqual([got.year.parts!.ncpt, got.year.parts!.taxes, got.year.income_net, got.year.saved_base, got.year.comp_regular], [1300, 1120, 1620, 1020, 2740]);
  assert.deepEqual(got.forecast.months.map((r) => r.cash), [150, 200, 270]);
  assert.deepEqual(got.income.arrivals, [{ month: "2027-03", kind: "LTIP", gross: 140, net: 70 }]);
});

test("a gift is untaxed, is not pay, and arrives in its month; one this month is there from the start", () => {
  const got = withIncome(file(), plan({ gifts: [{ name: "a", amt: 30, ym: "2027-02", on: true }, { name: "b", amt: 5, ym: "2026-12", on: true }] }));
  assert.deepEqual([got.year.income_net, got.year.comp_regular], [1030, 1500]);
  assert.deepEqual(got.forecast.months.map((r) => r.cash), [105, 135, 135]);
  assert.deepEqual(got.income.arrivals.map((a) => `${a.month} ${a.kind}`), ["2026-12 Gift", "2027-02 Gift", "2027-03 LTIP"]);
});
