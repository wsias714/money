import test from "node:test";
import assert from "node:assert/strict";
import { simulate } from "./moneyEngine.ts";
import { arrivalPicks, cashPath, lowest, matchSteps, whereItGoes } from "./whereItGoes.ts";
import type { DeferralRow, MoneyFile, PlanState, ProjectLine, ProjectPlan } from "./moneyTypes.ts";

// Every figure below is made up. December in progress: 10,000 in hand, a 50,000 bonus and 2,000 of regular pay still to come.
// Regular pay then falls 1,000 a month short of spending; a 30,000 LTIP lands in March and a 40,000 bonus the December after.
const line = (label: string, date: string, amount: number, more: Partial<ProjectLine> = {}): ProjectLine => ({ label, date, amount, in: false, state: "quoted", remaining: amount, late: false, ...more });
const project = (id: string, lines: ProjectLine[], status: ProjectPlan["status"] = "active", name = id): ProjectPlan =>
  ({ id, project: id, name, class: "home", status, paid: 0, received: 0, unscheduled: 0, updated_at: "", lines });
const row = (id: string, account: string, move?: number, more: Partial<DeferralRow> = {}): DeferralRow => ({ id, account, state: "do", due: "2029-12-31", move, ...more });
const plan = (over: Partial<PlanState> = {}) => ({ plans: [], budgets: {}, ratings: {}, use: false, ...over }) as unknown as PlanState;
const file = (projects: ProjectPlan[] = [], rows: DeferralRow[] = [], over: Partial<MoneyFile> = {}): MoneyFile => {
  let cash = 62000;
  const months = Array.from({ length: 24 }, (_, i) => {
    const month = `${2030 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`;
    const net_flow = -1000 + (month === "2030-03" ? 30000 : month === "2030-12" ? 40000 : 0);
    cash += net_flow;
    return { month, cash, invested: null, net_worth: 0, net_flow };
  });
  return { floor: 5000, ceiling: 12000, cash_now: 10000, data_through: "2029-12-20", current: { month: "2029-12", income_net: 52000, spend: 0, lump_net: 50000 },
    income: { take_monthly: 5000, match_january: 0, arrivals: [{ month: "2030-03", kind: "LTIP", gross: 50000, net: 30000 }, { month: "2030-12", kind: "Bonus", gross: 70000, net: 40000 }] },
    forecast: { months }, project_plans: projects, tax: { priorities: { year: 2029, as_of: "", rows } }, ...over } as unknown as MoneyFile;
};
/** The rows on screen must add up: what comes in, less what goes out, is what stays and what is invested. */
const adds = (w: ReturnType<typeof whereItGoes>) => {
  const out = w.items.reduce((s, x) => s + x.amount, 0);
  assert.ok(Math.abs(w.start + w.pick.net + w.regular - out - w.low.cash) < 1e-6);
  assert.ok(Math.abs(w.keep + w.held + w.safe - w.low.cash) < 1e-6);
};

test("the picks are this month's bonus, then every payment in the forecast", () => {
  assert.deepEqual(arrivalPicks(file()).map((p) => [p.label, p.net]), [["Dec 2029 Bonus", 50000], ["Mar 2030 LTIP", 30000], ["Dec 2030 Bonus", 40000]]);
  assert.equal(arrivalPicks(file([], [], { current: { month: "2030-01", income_net: 0, spend: 0 } }))[0].label, "Money you have now");
});

test("plans first, then the ceiling, and only the rest is safe to invest", () => {
  const w = whereItGoes(file([project("Roof", [line("Deposit", "2029-12", 4000), line("Balance", "2030-02", 20000), line("Trim", "2030-04", 7000)])]), plan());
  assert.deepEqual(w.items.map((x) => [x.label, x.amount, x.parts.length]), [["Roof", 24000, 2]]);      // April belongs to the March payment
  assert.deepEqual([w.low.month, w.low.cash, w.until], ["2030-02", 36000, "2030-02"]);
  assert.equal(w.regular, 0);                                                                             // +2,000 this month, -1,000 in January and in February
  assert.deepEqual([w.keep, w.safe, w.short], [12000, w.low.cash - 12000 - w.held, 0]);
  adds(w);
  const next = whereItGoes(file([project("Roof", [line("Trim", "2030-04", 7000)])]), plan(), "2030-03");
  assert.deepEqual(next.items.map((x) => [x.label, x.amount]), [["Roof", 7000]]);
  adds(next);
});

test("money a later, lower month needs is held back, not called safe", () => {
  const w = whereItGoes(file([project("Pool", [line("All of it", "2030-06", 60000)])]), plan());
  const lowest = Math.min(...cashPath(file([project("Pool", [line("All of it", "2030-06", 60000)])]), plan()).map((r) => r.cash));
  assert.equal(w.low.cash, 60000);
  assert.equal(w.safe, lowest - 12000);
  assert.ok(w.held > 0);
  assert.equal(w.heldFor, "2030-11");
  adds(w);
});

test("short cash: nothing to invest, and it says how far under the floor", () => {
  const w = whereItGoes(file([project("Roof", [line("Balance", "2030-01", 58000)])]), plan());
  assert.deepEqual([w.low.month, w.low.cash, w.safe, w.held, w.keep, w.short], ["2030-02", 2000, 0, 0, 2000, 3000]);
  adds(w);
});

test("a to-do that a plan carries is counted once, at the plan's live figure; ideas, paid lines and money in are not", () => {
  const kids = project("kids", [line("Send by the 28th", "2029-12", 9000, { keep: true })], "active", "Child Accounts top-up, two kids");
  const iras = project("iras", [line("Pat's IRA (last day in April)", "2030-01", 7000, { keep: true }), line("Sam's IRA", "2030-01", 7000, { keep: true, remaining: 3000 })], "active", "Backdoor Roth IRAs");
  const garage = project("Garage", [line("Deposit", "2029-12", 1000, { remaining: 0 }), line("Refund", "2030-01", 5000, { in: true })]);
  const m = file([kids, iras, garage, project("Boat", [line("Boat", "2030-01", 40000)], "idea")],
    [row("k", "Child Accounts, two kids", 9000), row("sam", "Sam's IRA (backdoor Roth)", 7000, { state: "later" }), row("pat", "Pat's IRA (backdoor Roth)", 7000, { sent: "2029-12-20" }), row("hsa", "Pat's HSA, next year's paycheck")]);
  const w = whereItGoes(m, plan());
  assert.deepEqual(w.items.map((x) => [x.steps.map((r) => r.id).join(), x.amount, x.kind]), [["k", 9000, "account"], ["pat", 7000, "account"], ["sam", 3000, "account"]]);
  assert.equal(w.items[1].steps[0].sent, "2029-12-20");                  // sent still counts until the plan shows it paid
  assert.equal(w.expected, 5000);
  assert.equal(cashPath(m, plan())[2].cash, simulate(m, plan())[1].cash);  // no second charge on top of the app's own forecast
  adds(w);
});

test("a to-do no plan carries is taken off on its own; once paid it is listed, not taken off again", () => {
  const w = whereItGoes(file([], [row("x", "Donor fund", 6000), row("y", "Your call", 4000, { state: "optional" })]), plan());
  assert.deepEqual(w.items.map((x) => [x.label, x.amount]), [["Donor fund", 6000]]);
  assert.equal(w.low.cash, 54000);
  const gone = whereItGoes(file([], [row("x", "Donor fund", 6000, { sent: "2029-12-01" })]), plan());
  assert.deepEqual([gone.items.length, gone.paid.map((x) => x.label), gone.low.cash], [0, ["Donor fund"], 60000]);
  const paid = whereItGoes(file([project("f", [line("Donor fund gift", "2029-12", 6000, { keep: true, remaining: 0 })])], [row("x", "Donor fund", 6000)]), plan());
  assert.deepEqual([paid.items.length, paid.paid[0].amount, paid.low.cash], [0, 6000, 60000]);
  // switching the plan to an idea leaves its to-do out too
  assert.equal(matchSteps(file([project("f", [line("Donor fund gift", "2029-12", 6000, { keep: true })], "idea")], [row("x", "Donor fund", 6000)])).loose.length, 0);
});

test("your own plans count, and a month invests only what no later month needs", () => {
  const m = file(), p = plan({ plans: [{ id: 1, name: "Sofa", amt: 3000, m: 0, ym: "2030-01", on: true }, { id: 2, name: "Off", amt: 9000, m: 0, ym: "2030-01", on: false }] });
  assert.deepEqual(whereItGoes(m, p).items.map((x) => [x.label, x.amount]), [["Sofa", 3000]]);
  const path = cashPath(m, p);
  assert.ok(path.every((r) => r.moved >= 0 && Math.abs(r.checking + r.invested - r.cash) < 1e-6));
  assert.equal(path.reduce((s, r) => s + r.moved, 0), path[path.length - 1].invested);
  assert.equal(whereItGoes(m, p).safe, path[0].moved);
});

test("the lowest point, what is free, and a project's own what-if all read the one path, a loose to-do and this month included", () => {
  const roof = project("Roof", [line("Balance", "2030-02", 20000)]), rows = [row("ira", "IRA", 7000)];
  for (const [month, through] of [["2029-12", "2029-12-31"], ["2030-01", "2030-01-01"], ["2030-01", "2030-01-15"], ["2030-02", "2030-02-01"]]) {
    const base = file([roof], rows), m = { ...base, data_through: through, current: { ...base.current, month }, forecast: { months: base.forecast.months.filter((r) => r.month > month) } } as MoneyFile;
    const path = cashPath(m, plan());
    assert.equal(path[0].free, Math.max(0, lowest(path).cash - m.floor));
    path.forEach((r, i) => assert.equal(r.free, Math.max(0, Math.min(...path.slice(i).map((x) => x.cash)) - m.floor)));
    assert.deepEqual(cashPath(m, plan(), [roof]), path);                                    // the project sheet's "at likely costs" is the Outlook's own
    assert.ok(lowest(cashPath(m, plan(), [])).cash > lowest(path).cash);
    assert.equal(lowest(cashPath(m, plan(), [])).cash, lowest(cashPath({ ...m, project_plans: [] }, plan())).cash);
  }
});
