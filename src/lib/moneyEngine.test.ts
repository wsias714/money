import { test } from "node:test";
import assert from "node:assert/strict";
import { allocGroups, cashBand, lumpSplit, oneOffPay, allocationFlags, assume, balanceSolve, isThisMonth, itemIndex, itemMonth, restOfMonth, surplus, budgetDelta, deferral, fmtK, monthLabel, simulate, taxRoom, yearSummary, weekly, planFor, defaultPlanYear } from "./moneyEngine.ts";
import type { MoneyFile, PlanState, SpendLine } from "./moneyTypes.ts";

// Every figure below is made up.
const line = (key: string, n12: number, kind: SpendLine["kind"] = "habit", layer: SpendLine["layer"] = "fun"): SpendLine =>
  ({ key, name: key, layer, kind, n12, n3: n12 / 12, n30: n12 / 12, usual30: n12 / 12 });

const months = Array.from({ length: 24 }, (_, i) => {
  const y = 2030 + Math.floor(i / 12), mo = (i % 12) + 1;
  return { month: `${y}-${String(mo).padStart(2, "0")}`, cash: 50000, invested: 100000, net_worth: 200000, net_flow: 0 };
});

const file = (over: Partial<MoneyFile> = {}): MoneyFile => ({
  v: 1, built_at: "2030-01-01T00:00:00Z", data_through: "2029-12-31", floor: 20000, ceiling: 80000, cash_now: 50000,
  income: { take_monthly: 10000, arrivals: [{ month: "2030-03", kind: "Bonus", gross: 40000, net: 24000 }], match_january: 1000 },
  year: { label: "2030", income_net: 150000, usual_spend: 90000, saved_base: 60000, rate_base: 0.4 },
  tax: { marginal_rate: 0.4, estimated_year: 30000, room: [{ id: "a", label: "Plan A", limit: 10000, planned: 4000, note: "" }, { id: "b", label: "Plan B", limit: 5000, planned: 5000, note: "" }] },
  spend: { usual_year: 90000, needs_12m: 60000, lines: [line("rent", 30000, "time", "need"), line("food", 6000), line("trips", 12000, "memory", "rich"), line("gym", 3000, "health", "up")] },
  trends: [], top_line: {} as MoneyFile["top_line"], insights: [], bills: [],
  allocation: { classes: [{ name: "Stocks", value: 70 }, { name: "Bonds", value: 30 }], accounts: [{ id: "x", label: "Taxable", kind: "Taxable", value: 1000, cash_pct: 12 }, { id: "y", label: "IRA", kind: "IRA", value: 1000, cash_pct: 1 }], cash_flag_pct: 5, drift_flag_pts: 5 },
  forecast: { months }, balance_sheet: { now: {}, dec_this: {}, dec_next: {} }, businesses: [],
  plan: plan(), ...over,
});
function plan(over: Partial<PlanState> = {}): PlanState {
  return {
    version: 1, updated_at: "", target: 20, plans: [], next_id: 1, names: ["A", "B"], ratings: {}, later: [3, 3], now: {}, budgets: {},
    min_save: 10, lens: false, use: false, mix_targets: {}, deferral_pct: 0, ...over,
  };
}
const total = (a: number[]) => a.reduce((s, v) => s + v, 0);

test("cash above the ceiling is the running brokerage surplus", () => {
  const m = file();
  assert.deepEqual(surplus(m, 50000), { checking: 50000, brokerage: 0 });
  assert.deepEqual(surplus(m, 80000), { checking: 80000, brokerage: 0 });
  assert.deepEqual(surplus(m, 95000), { checking: 80000, brokerage: 15000 });
});

test("this month's one-off pay fills checking to the ceiling before brokerage", () => {
  const m = file({ cash_now: 70000, ceiling: 80000, current: { month: "2030-12", income_net: 20000, spend: 5000, lump_net: 30000 } });
  assert.deepEqual(lumpSplit(m), { toChecking: 25000, toBrokerage: 5000 });
  assert.deepEqual(lumpSplit(file({ cash_now: 50000, ceiling: 80000, current: { month: "2030-12", income_net: 5000, spend: 5000, lump_net: 10000 } })), { toChecking: 10000, toBrokerage: 0 });
  assert.deepEqual(lumpSplit(file({ cash_now: 90000, ceiling: 80000, current: { month: "2030-12", income_net: 0, spend: 0, lump_net: 10000 } })), { toChecking: 0, toBrokerage: 10000 });
  assert.equal(lumpSplit(file()), null);
});

test("equal ratings with the lens off return the spent-now amounts", () => {
  const m = file();
  const r = balanceSolve(m, plan());
  [6000, 12000, 3000].forEach((v, i) => assert.ok(Math.abs(r.mid[i] - v) < 1, `line ${i}: ${r.mid[i]}`));
  assert.ok(Math.abs(r.share[0] - 1) < 1e-6 && Math.abs(r.share[1] - 1) < 1e-6);
});

test("budgets plus saving sum to the amount available after needs", () => {
  const m = file();
  const p = plan({ ratings: { food: [5, 1], trips: [1, 5], gym: [4, 2] }, later: [2, 4], lens: true });
  const r = balanceSolve(m, p);
  const B = 150000 - 60000;
  for (const x of [r.solo[0], r.solo[1], r.mid]) assert.ok(Math.abs(total(x) - B) < 1, String(total(x)));
});

test("raising a rating never lowers that person's own amount", () => {
  const m = file();
  let prev = -Infinity;
  for (let k = 0; k <= 5; k++) {
    const r = balanceSolve(m, plan({ ratings: { trips: [k, 3] } }));
    assert.ok(r.solo[0][1] >= prev - 1e-6, `rating ${k}`);
    prev = r.solo[0][1];
  }
});

test("year summary on the headline basis: the saving that happens on its own is in, principal is neutral, the target is of total compensation", () => {
  const m = file({ year: { label: "2030", income_net: 150000, usual_spend: 90000, saved_base: 60000, rate_base: 0.4, comp_regular: 400000, auto_saved: 50000, principal_neutral: 20000 } });
  const y = yearSummary(m, plan({ plans: [{ id: 1, name: "x", amt: 6000, m: 2, on: true }] }));
  assert.equal(y.budget, 150000 + 50000 - 20000 - 0.2 * 400000 - 90000);   // target 20 in the test plan: saved 90k against 80k wanted
  assert.ok(Math.abs(y.rate_base - (60000 + 50000 - 20000) / 400000) < 1e-9);
  assert.ok(Math.abs(y.rate_plans - (54000 + 50000 - 20000) / 400000) < 1e-9);
});

test("zero income and all-zero ratings give no NaN", () => {
  const zero = file({ year: { label: "2030", income_net: 0, usual_spend: 0, saved_base: 0, rate_base: 0 } });
  const p = plan({ ratings: { food: [0, 0], trips: [0, 0], gym: [0, 0] }, later: [0, 0] });
  for (const m of [zero, file()]) {
    const r = balanceSolve(m, p);
    for (const v of [...r.solo[0], ...r.solo[1], ...r.mid, ...r.share]) assert.ok(Number.isFinite(v));
    const y = yearSummary(m, p);
    for (const v of Object.values(y)) assert.ok(Number.isFinite(v));
  }
  const empty = file({ spend: { usual_year: 0, needs_12m: 0, lines: [] } });
  const r = balanceSolve(empty, plan());
  assert.equal(r.mid.length, 1);
  assert.ok(Number.isFinite(r.mid[0]));
});

test("plans reduce cash and net worth by exactly their amount from their month", () => {
  const m = file();
  const p = plan({ plans: [{ id: 1, name: "x", amt: 5000, m: 4, on: true }, { id: 2, name: "off", amt: 9999, m: 1, on: false }] });
  const rows = simulate(m, p);
  assert.equal(rows.length, 24);
  rows.forEach((r, i) => {
    assert.equal(r.cash, i < 4 ? 50000 : 45000);
    assert.equal(r.net_worth, i < 4 ? 200000 : 195000);
  });
  assert.equal(rows[0].free, 25000);
  assert.equal(rows[23].free, 25000);
});

test("year summary: budget, left and rates", () => {
  const p = plan({ plans: [{ id: 1, name: "x", amt: 6000, m: 2, on: true }, { id: 2, name: "next year", amt: 1000, m: 14, on: true }] });
  const y = yearSummary(file(), p);
  assert.equal(y.budget, 150000 * 0.8 - 90000);
  assert.equal(y.planned, 6000);
  assert.equal(y.left, 30000 - 6000);
  assert.ok(Math.abs(y.rate_base - 0.4) < 1e-9);
  assert.ok(Math.abs(y.rate_plans - 54000 / 150000) < 1e-9);
});

test("budget delta feeds the overlay only when in use", () => {
  const m = file();
  const p = plan({ budgets: { food: 3600 } });
  assert.equal(budgetDelta(m, p), 0);
  const on = { ...p, use: true };
  assert.equal(budgetDelta(m, on), -2400);
  assert.equal(simulate(m, on)[11].cash, 50000 + 2400);
});

test("allocation, tax room, deferral and formatting", () => {
  const m = file();
  const f = allocationFlags(m, plan({ mix_targets: { Stocks: 60, Bonds: 40 } }));
  assert.deepEqual(f.map((x) => x.id), ["mix:Stocks", "mix:Bonds", "cash:x"]);
  assert.equal(taxRoom(m).unused, 6000);
  const d = deferral(m, 25);
  assert.equal(d.deferred, 10000);
  assert.equal(d.taxPostponed, 4000);
  assert.equal(d.cashLower, 6000);
  assert.equal(fmtK(12345), "$12.3k");
  assert.equal(fmtK(-950), "-$950");
  assert.equal(monthLabel("2030-01"), "Jan 30");
});

test("assumptions: the plan's own value, else the file's, else the default", () => {
  const m = file();
  assert.deepEqual(assume(m, plan()), { drift: 5, cash: 5, floor: 35, usual: 20 });
  assert.deepEqual(assume(m, plan({ drift_pts: 8, cash_pct: 10, floor_pct: 0, usual_pct: 30 })), { drift: 8, cash: 10, floor: 0, usual: 30 });
  const bare = file({ allocation: { ...m.allocation, drift_flag_pts: null, cash_flag_pct: 7 } });
  assert.deepEqual(assume(bare, plan()), { drift: 5, cash: 7, floor: 35, usual: 20 });   // the file's idle-cash value stands in until the plan sets one
  assert.equal(assume(m, plan({ floor_pct: 500 })).floor, 100);                          // never outside 0 to 100
});

test("a looser line floor lets Balance move a line further; a stricter one pins it", () => {
  const p = plan({ ratings: { food: [5, 5], trips: [1, 1], gym: [1, 1] }, lens: false });
  const loose = balanceSolve(file(), { ...p, floor_pct: 0 });
  const tight = balanceSolve(file(), { ...p, floor_pct: 100 });
  assert.ok(tight.mid[1] >= 12000 - 1e-6 && tight.mid[2] >= 3000 - 1e-6, "100 percent floor keeps every line at least where it is");
  assert.ok(loose.mid[1] < tight.mid[1] - 1, "a 0 percent floor lets a low-rated line shrink");
});

test("the drift and idle-cash flags follow the plan's assumptions", () => {
  const m = file();
  const p = plan({ mix_targets: { Stocks: 62 } });                                       // 70% held vs 62% target: 8 points off
  assert.equal(allocationFlags(m, p).filter((f) => f.id.startsWith("mix")).length, 1);
  assert.equal(allocationFlags(m, { ...p, drift_pts: 9 }).filter((f) => f.id.startsWith("mix")).length, 0);
  assert.equal(allocationFlags(m, p).filter((f) => f.id.startsWith("cash")).length, 1);   // Taxable holds 12% cash, over the 5% line
  assert.equal(allocationFlags(m, { ...p, cash_pct: 15 }).filter((f) => f.id.startsWith("cash")).length, 0);
  assert.equal(allocationFlags(m, { ...p, cash_pct: 12 }).filter((f) => f.id.startsWith("cash")).length, 1);   // at the line counts, as on Overview
});

test("a plan item keeps its calendar month when the forecast rolls forward a month", () => {
  const item = { id: 1, name: "roof", amt: 7000, m: 4, ym: "2030-05", on: true };
  const before = simulate(file(), plan({ plans: [item] }));
  const rolled = file({ forecast: { months: months.slice(1) } });                       // a month later: the first month is now 2030-02
  const after = simulate(rolled, plan({ plans: [item] }));
  assert.equal(before.find((r) => r.plans > 0)?.month, "2030-05");
  assert.equal(after.find((r) => r.plans > 0)?.month, "2030-05");
  assert.equal(itemIndex(rolled, item), 3);
  // an item from before ym existed has only its count, which does move; that is why ym is stored now
  assert.equal(itemMonth(rolled, { ...item, ym: undefined }), "2030-06");
});

test("a plan item whose month is already past is not simulated, and counts in the year only if its month is in it", () => {
  const m = file({ forecast: { months: months.slice(3) } });                            // forecast now starts 2030-04
  const past = { id: 1, name: "done", amt: 5000, m: 0, ym: "2030-02", on: true };
  assert.equal(itemIndex(m, past), -1);
  assert.equal(simulate(m, plan({ plans: [past] })).every((r) => r.plans === 0), true);
  assert.equal(yearSummary(m, plan({ plans: [past] })).planned, 5000);                   // still in the plan year, so it still used the year's budget
  assert.equal(yearSummary(m, plan({ plans: [{ ...past, ym: "2029-11" }] })).planned, 0);   // a different year does not
  assert.equal(yearSummary(m, plan({ plans: [{ ...past, ym: "2030-06" }] })).planned, 5000);
});

test("what is still due this month counts in the plan year and shifts every cash row", () => {
  const base = file();
  const cur = { month: "2029-12", income_net: 100000, spend: 8000 };
  const m = file({ year: { ...base.year, label: "2029" }, current: cur });
  const plain = file({ year: { ...base.year, label: "2029" } });
  assert.deepEqual(restOfMonth(m), { month: "2029-12", income: 100000, spend: 8000, lump: 0 });
  assert.equal(yearSummary(m, plan()).income, 150000 + 100000);
  assert.equal(yearSummary(m, plan()).usual, 90000 + 8000);
  const lift = simulate(m, plan())[0].cash - simulate(plain, plan())[0].cash;
  assert.equal(lift, 92000);                                                              // pay in less spending, from the first forecast month on
  assert.equal(simulate(m, plan())[23].cash - simulate(plain, plan())[23].cash, 92000);
  assert.equal(yearSummary(file({ current: cur }), plan()).income, 150000);               // a month outside the plan year is not added to it
});

test("a plan dated this month comes out of cash from the first forecast month and counts in its year", () => {
  const m = file({ year: { label: "2029", income_net: 150000, usual_spend: 90000, saved_base: 60000, rate_base: 0.4 }, current: { month: "2029-12", income_net: 0, spend: 0 } });
  const item = { id: 1, name: "now", amt: 6000, m: 0, ym: "2029-12", on: true };
  assert.equal(isThisMonth(m, item), true);
  assert.equal(itemIndex(m, item), -1);
  assert.equal(simulate(m, plan({ plans: [item] }))[0].cash, simulate(m, plan())[0].cash - 6000);
  assert.equal(yearSummary(m, plan({ plans: [item] })).planned, 6000);
});


test("the planner is built on regular pay: one-off pay in the year and in the month in progress is left out, and shown as its own figure", () => {
  const m = file({ year: { label: "2030", income_net: 150000, lump_net: 30000, usual_spend: 90000, saved_base: 60000, rate_base: 0.4 },
                   current: { month: "2030-12", income_net: 100000, spend: 8000, lump_net: 90000 } });
  assert.equal(yearSummary(m, plan()).income, 150000 - 30000 + (100000 - 90000));
  assert.equal(oneOffPay(m), 30000 + 90000);
  assert.equal(oneOffPay(file({ year: { label: "2030", income_net: 1, lump_net: 5, usual_spend: 1, saved_base: 0, rate_base: 0 }, current: { month: "2029-12", income_net: 9, spend: 1, lump_net: 9 } })), 5);   // a month outside the plan year is not in it
});

test("asset classes roll up by the desk's group, Other last, and a target on a group is checked like a class", () => {
  const m = file({ allocation: { classes: [{ name: "A1", value: 30, group: "Stocks" }, { name: "A2", value: 30, group: "Stocks" }, { name: "B1", value: 30, group: "Bonds" }, { name: "Gap", value: 10, group: "Other" }], accounts: [], cash_flag_pct: 5, drift_flag_pts: null } });
  assert.deepEqual(allocGroups(m), [{ name: "Stocks", value: 60 }, { name: "Bonds", value: 30 }, { name: "Other", value: 10 }]);
  const flags = allocationFlags(m, plan({ mix_targets: { Stocks: 40 } }));
  assert.equal(flags.length, 1);
  assert.match(flags[0].text, /^Stocks: 20 points over target/);
  assert.deepEqual(allocGroups(file({})), []);
});

test("the cash band widens with the square root of the months out, from the steady months' spread", () => {
  const row = (left: number, lump = false) => ({ month: "2030-01", gross: 0, wages: 0, ncpt: 0, awt: 0, taxes: 0, spend: 0, left, lump });
  const m = file({ monthly: [1000, 3000, 1000, 3000, 1000, 3000, 999999].map((l, i) => row(l, i === 6)) });
  const b = cashBand(m, [100000, 100000, 100000, 100000])!;
  const sigma = Math.sqrt(6 * 1000 ** 2 / 5);                   // mean 2000, six deviations of 1000, n-1
  assert.ok(Math.abs(b.sigma - sigma) < 1e-6);
  assert.ok(Math.abs(b.low[0] - (100000 - 1.28 * sigma)) < 1e-6 && Math.abs(b.low[3] - (100000 - 1.28 * sigma * 2)) < 1e-6);
  assert.equal(cashBand(file({ monthly: [row(1), row(2)] }), [1]), null);
  assert.equal(cashBand(file({}), [1]), null);
});

test("project plans: every active class lowers cash, money in never does, late money out lands now", () => {
  const l = (date: string, remaining: number, over = {}) => ({ label: "x", date, amount: remaining, in: false, state: "quoted" as const, remaining, late: false, ...over });
  const p = (id: string, cls: "home" | "awt", status: "active" | "idea", lines: ReturnType<typeof l>[]) =>
    ({ id, project: id, name: id, class: cls, status, paid: 0, received: 0, unscheduled: 0, updated_at: "", lines });
  const m = file({ current: { month: "2029-12", income_net: 0, spend: 0 }, project_plans: [
    p("home", "home", "active", [l("2030-02", 1000)]),
    p("awt", "awt", "active", [l("2029-10", 500, { late: true }), l("2030-03", 9000, { in: true })]),
    p("idea", "home", "idea", [l("2030-01", 7000)])] });
  const rows = simulate(m, plan());
  assert.deepEqual(rows.slice(0, 3).map((r) => r.cash), [49500, 48500, 48500]);
  assert.deepEqual(rows.slice(0, 3).map((r) => r.money_in), [0, 0, 9000]);
  assert.deepEqual(rows.slice(0, 3).map((r) => r.projects), [0, 1000, 0]);
});

test("insights: three a week, the next three on Monday, and round again", () => {
  const items = [1, 2, 3, 4, 5, 6, 7], at = (day: number) => weekly(items, new Date(2030, 0, day, 12));
  assert.deepEqual(at(7), at(13));                                   // Monday to Sunday is one set
  assert.notDeepEqual(at(13), at(14));
  assert.equal(new Set([...at(7), ...at(14), ...at(21)]).size, 7);   // all seen within three weeks
  assert.equal(at(7).length, 3);
  assert.deepEqual(weekly([1, 2], new Date()), [1, 2]);
});

test("three-point estimates: each unpaid payment moves to its low or high, money in stays", async () => {
  const { atCase } = await import("./moneyEngine.ts");
  const l = (over = {}) => ({ label: "x", date: "2030-02", amount: 100, low: 80, high: 150, in: false, state: "estimate" as const, remaining: 100, late: false, ...over });
  const p = { id: "p", project: "p", name: "p", class: "home" as const, status: "active" as const, paid: 0, received: 0, unscheduled: 0, updated_at: "", lines: [l(), l({ remaining: 0 }), l({ in: true })] };
  assert.deepEqual(atCase(p, "low").lines.map((x) => x.remaining), [80, 0, 100]);
  assert.deepEqual(atCase(p, "high").lines.map((x) => x.remaining), [150, 0, 100]);
});

test("a picked plan month stays inside a forecast that got shorter", async () => {
  const { keepPick } = await import("./moneyEngine.ts");
  assert.deepEqual([keepPick(11, 12), keepPick(11, 9), keepPick(-1, 9), keepPick(0, 0)], [11, 8, -1, -1]);
});

test("the plan year switches to next year from October and counts its project payments", () => {
  const year = { label: "2030", income_net: 100000, usual_spend: 80000, saved_base: 20000, rate_base: 0.2 };
  const line = (date: string, amount: number, extra = {}) => ({ label: "x", date, amount, remaining: amount, in: false, late: false, state: "estimate", ...extra });
  const file = { data_through: "2030-10-02", year, next_year: { ...year, label: "2031", income_net: 110000 }, project_plans: [
    { name: "Trip", status: "active", lines: [line("2031-04-01", 9000), line("2030-11-01", 500), line("2031-05-01", 100, { in: true })] },
    { name: "Idea", status: "idea", lines: [line("2031-04-01", 7000)] }] } as unknown as MoneyFile;
  assert.equal(defaultPlanYear(file), "next");
  assert.equal(defaultPlanYear({ ...file, data_through: "2030-02-02" }), "this");
  const y = yearSummary(planFor(file, "next"), { target: 10, plans: [] } as unknown as PlanState);
  assert.deepEqual([y.income, y.projects, y.planned, y.budget, y.left], [110000, 9000, 9000, 19000, 10000]);
});

test("a whole-year file adds nothing of the month in progress and sets no one-off pay aside", () => {
  const parts = { salary: 1, bonus: 1, ltip: 1, ncpt: 1, awt: 1, invest: 1, employer: 1, taxes: 1, health: 1, ncpt_source: "plan" };
  const file = { current: { month: "2030-12", income_net: 50000, spend: 4000, lump_net: 40000 },
    year: { label: "2030", income_net: 300000, lump_net: 0, usual_spend: 150000, saved_base: 150000, rate_base: 0.5, comp_regular: 400000, auto_saved: 60000, principal_neutral: 20000, parts } } as unknown as MoneyFile;
  assert.equal(oneOffPay(file), 0);
  const y = yearSummary(file, { target: 25, plans: [] } as unknown as PlanState);
  assert.deepEqual([y.income, y.usual, y.budget, y.rate_base], [300000, 150000, 90000, 0.475]);
});
