import test from "node:test";
import assert from "node:assert/strict";
import { applyWhatIf, isWhatIf, NO_WHATIF, spendStep, stepBuy, toggle } from "./whatIf.ts";
import { cashPath, whereItGoes } from "./whereItGoes.ts";
import type { MoneyFile, PlanState } from "./moneyTypes.ts";

// Every figure below is made up.
const line = (date: string, amount: number, low: number, high: number) => ({ label: "x", date, amount, low, high, in: false, state: "estimate", remaining: amount, late: false });
const m = {
  floor: 1000, ceiling: 5000, cash_now: 20000, data_through: "2029-12-20", current: { month: "2029-12", income_net: 0, spend: 0 }, spend: { usual_year: 60000, needs_12m: 0, lines: [] },
  year: { label: "2029", income_net: 0, usual_spend: 60000 }, next_year: { label: "2030", income_net: 0, usual_spend: 60000 }, income: { arrivals: [] }, tax: {},
  forecast: { months: Array.from({ length: 24 }, (_, i) => ({ month: `${2030 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`, cash: 20000, invested: null, net_worth: 90000, net_flow: 0 })) },
  project_plans: [{ id: "roof", name: "Roof", status: "active", lines: [line("2030-02", 6000, 4000, 9000)] }, { id: "boat", name: "Boat", status: "idea", lines: [line("2030-03", 3000, 3000, 3000)] }],
} as unknown as MoneyFile;
const plan = { plans: [{ id: 1, name: "Sofa", amt: 2000, m: 0, ym: "2030-01", on: true }], budgets: {}, use: false } as unknown as PlanState;
const end = (w: typeof NO_WHATIF) => { const x = applyWhatIf(m, plan, w); return cashPath(x.m, x.plan)[12].cash; };

test("with every dial at rest nothing changes", () => {
  assert.equal(isWhatIf(NO_WHATIF), false);
  assert.equal(applyWhatIf(m, plan, NO_WHATIF).m, m);
  assert.equal(end(NO_WHATIF), 12000);
});

test("each dial moves cash the way it says, and the answers move with it", () => {
  assert.equal(spendStep(m), 500);
  assert.equal(end({ ...NO_WHATIF, spend: -1 }), 12000 + 12 * 500);
  assert.equal(end({ ...NO_WHATIF, spend: 1 }), 12000 - 12 * 500);
  assert.equal(end({ ...NO_WHATIF, cost: "low" }), 14000);
  assert.equal(end({ ...NO_WHATIF, cost: "high" }), 9000);
  assert.equal(end({ ...NO_WHATIF, on: { "p:roof": false } }), 18000);
  assert.equal(end({ ...NO_WHATIF, on: { "p:boat": true } }), 9000);
  assert.equal(end({ ...NO_WHATIF, on: { "m:1": false } }), 14000);
  assert.equal(end({ ...NO_WHATIF, buy: 5000, buyAt: 4 }), 7000);
  assert.equal(end({ ...NO_WHATIF, buy: 5000, buyAt: 0 }), 7000);
  const x = applyWhatIf(m, plan, { ...NO_WHATIF, buy: 5000, buyAt: 4 });
  assert.equal(whereItGoes(m, plan).safe - whereItGoes(x.m, x.plan).safe, 5000);
  assert.equal(applyWhatIf(m, plan, { ...NO_WHATIF, spend: 1 }).m.next_year!.usual_spend, 66000);
  assert.equal(plan.plans.length, 1);                                      // the saved plan is untouched
});

test("a toggle back at the saved setting is no what-if, and the purchase dial steps through round amounts", () => {
  const off = toggle(NO_WHATIF, "p:roof", true);
  assert.deepEqual(off.on, { "p:roof": false });
  assert.equal(isWhatIf(toggle(off, "p:roof", true)), false);
  assert.deepEqual([stepBuy(0, 1), stepBuy(5000, -1), stepBuy(0, -1), stepBuy(12345, 1)], [1000, 2500, 0, 15000]);
});
