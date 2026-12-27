import test from "node:test";
import assert from "node:assert/strict";
import { closesLabel, gainOn, bridge, changeOf, earnsVsCosts, holdingRows, idleCash, milestones, perf, perfSeries, projCols, projGroups, rateLadder, resetMonth, sheetGroups, shortHistory, spareTen, totals, totalYield, typeRows, yieldOf } from "./moneyAssets.ts";
import type { BalanceLine, InvAccount, NetWorthPath } from "./moneyTypes.ts";

// Every figure below is made up.
const L = (line: string, group: string, side: "asset" | "debt", value: number, more: Partial<BalanceLine> = {}): BalanceLine =>
  ({ line, group, side, value, basis: "x", as_of: "2026-12-06", stale: false, ...more });
const LINES: BalanceLine[] = [
  L("The home", "Real estate", "asset", 1000, { prior: 960, earns: 0, loan: "Home loan", rent: false }),
  L("The rental", "Real estate", "asset", 500, { prior: 480, earns: 40, loan: "Rental loan", rent: true }),
  L("401(k) 1", "401(k)s", "asset", 300, { prior: 200, earns: 9, inv: 0 }),
  L("Taxable", "Taxable and employer stock", "asset", 100, { prior: 90, earns: 4, inv: 1 }),
  L("Savings", "Cash", "asset", 50, { prior: 40, earns: 1.5 }),
  L("Car", "Vehicles", "asset", 20, { prior: 25, earns: 0 }),
  L("LTIP paid Mar 2027", "Pay owed to you", "asset", 70),
  L("Home loan", "Mortgages", "debt", 600, { prior: 610, rate: 0.06, earns: 35 }),
  L("Rental loan", "Mortgages", "debt", 250, { prior: 260, rate: 0.03, earns: 7.5 }),
  L("Credit cards", "Credit cards", "debt", 9, { prior: 7 }),
];
const ACCTS: InvAccount[] = [
  { kind: "401(k)", n: 1, of: 1, value: 300, days_old: 1, stale: false, statement: false, cash_pct: 0, prior: 200, added: 70, market: 30, earns: 9,
    series: Array.from({ length: 13 }, (_, i) => 200 + (100 * i) / 12), by_month: Array(12).fill(70 / 12),
    holdings: [{ fund: "Index", sym: "IDX", cls: "US stock", value: 250, cost: 200, er: 0.1, earns: 8, gain: 25, since: "2026-02-22" }, { fund: "Bond", sym: "BND", cls: "Bonds", value: 50, cost: null, er: null, earns: 1, gain: 5, since: "2026-02-22" }] },
  { kind: "Taxable", n: 1, of: 1, value: 100, days_old: 1, stale: false, statement: false, cash_pct: 12, prior: 90, added: null, market: null, why: "feed", earns: 4,
    holdings: [{ fund: "Index", sym: "IDX", cls: "US stock", value: 88, cost: null, er: 0.1, earns: 3, gain: 4, since: "2026-02-22" }, { fund: "Money market", sym: "MM", cls: "Cash", value: 12, cost: null, er: null, earns: 1, gain: null, since: "" }] },
];

test("a year-ago change comes with its percent and is null when there is no reading", () => {
  assert.deepEqual(changeOf(110, 100), { prior: 100, change: 10, pct: 0.1 });
  assert.equal(changeOf(110, null), null);
  assert.equal(changeOf(5, 0)!.pct, null);
});

test("groups follow the screen's order, leave pay owed out, and total value, change and cash paid", () => {
  const g = sheetGroups(LINES);
  assert.deepEqual(g.map((x) => x.name), ["Property", "Retirement and HSA", "Investments", "Cash", "Other"]);
  assert.equal(g[0].value, 1500);
  assert.equal(g[0].change, 60);
  assert.equal(g[0].earns, 40);
  assert.ok(!g.some((x) => x.lines.some((y) => y.l.group === "Pay owed to you")));
});

test("totals: owns, owes, net worth without pay owed, and the change counts only lines with a year-ago reading", () => {
  const t = totals(LINES);
  assert.equal(t.owns, 1970);
  assert.equal(t.owed, 859);
  assert.equal(t.nw, 1111);
  assert.equal(t.owedToYou, 70);
  assert.equal(t.ownsChange, 40 + 20 + 100 + 10 + 10 - 5);
  assert.equal(t.owedChange, -10 - 10 + 2);
  assert.equal(t.change, 175 + 18);
  assert.equal(t.missing, 0);
  const partial = totals([...LINES, L("New account", "Cash", "asset", 1000)]);
  assert.equal(partial.missing, 1);
  assert.equal(partial.nw, 2111);
  assert.equal(partial.change, t.change);   // the new account has no year-ago reading, so it adds nothing to the change
});

test("yield on value is cash over value; on equity a loan's interest comes off and the loan comes off the base", () => {
  const home = yieldOf(LINES[0], LINES, "value"), rental = yieldOf(LINES[1], LINES, "value");
  assert.equal(home.pct, 0);
  assert.ok(Math.abs(rental.pct! - 0.08) < 1e-9);
  const eq = yieldOf(LINES[1], LINES, "equity");
  assert.equal(eq.cash, 40 - 7.5);
  assert.equal(eq.base, 500 - 250);
  assert.ok(Math.abs(eq.pct! - 32.5 / 250) < 1e-9);
  assert.ok(yieldOf(LINES[0], LINES, "equity").pct! < 0);   // a home with no rent costs its loan's interest
  assert.equal(yieldOf(L("X", "Cash", "asset", 10), LINES, "value").pct, null);   // not known is not zero
});

test("earnings against costs: paid, what reaches the bank, interest, gap; whole-sheet yield both ways", () => {
  const e = earnsVsCosts(LINES);
  assert.equal(e.paid, 0 + 40 + 9 + 4 + 1.5 + 0);
  assert.equal(e.usable, 40 + 4 + 1.5);       // the 401(k)'s stays inside
  assert.equal(e.interest, 42.5);
  assert.equal(e.gap, e.paid - 42.5);
  assert.equal(totalYield(LINES, "value").pct, e.paid / 1970);
  assert.equal(totalYield(LINES, "equity").pct, e.gap / 1111);
});

test("the bridge adds up to the change, with money added and market gain from the accounts that could be split", () => {
  const b = bridge(LINES, ACCTS);
  assert.equal(b.change, 193);
  const get = (k: string) => b.items.find((x) => x.key === k)?.amt ?? 0;
  assert.equal(get("added"), 70);
  assert.equal(get("market"), 30);
  assert.equal(get("unsplit"), 10);             // the taxable account's change, not split
  assert.equal(get("homes"), 60);
  assert.equal(get("cash"), 10);
  assert.equal(get("cars"), -5);
  assert.equal(get("loans"), 20);               // two mortgages paid down
  assert.equal(get("cards"), -2);
  assert.equal(b.items.reduce((a, x) => a + x.amt, 0), b.change);
});

test("the bridge still adds up when an account's value and its line disagree", () => {
  const b = bridge(LINES, [{ ...ACCTS[0], market: 25 }, ACCTS[1]]);
  assert.equal(b.items.reduce((a, x) => a + x.amt, 0), b.change);
  assert.equal(b.items.find((x) => x.key === "else")?.amt, 5);
});

test("the rates ladder sorts costs and earnings together; after tax takes the marginal rate off taxed earnings and the loan's interest", () => {
  const before = rateLadder(LINES, 0.4, false);
  assert.deepEqual(before.slice(0, 2).map((r) => r.name), ["The rental, on value", "Home loan"]);   // 8% earned, then 6% charged
  assert.ok(before.some((r) => r.name === "The rental, on value" && Math.abs(r.rate - 0.08) < 1e-9 && !r.cost));
  const after = rateLadder(LINES, 0.4, true);
  assert.ok(Math.abs(after.find((r) => r.name === "Home loan")!.rate - 0.036) < 1e-9);
  assert.ok(Math.abs(after.find((r) => r.name === "401(k) 1")!.rate - 0.03) < 1e-9);   // inside the account: not taxed this year
  assert.ok(Math.abs(after.find((r) => r.name === "Savings")!.rate - 0.03 * 0.6) < 1e-9);
  assert.equal(before.find((r) => r.name === "Credit cards")!.rate, 0);
});

test("a spare $10,000 compares the loans, savings and the brokerage", () => {
  const rows = spareTen(LINES, 0, false);
  assert.equal(rows.find((r) => r.label.includes("home loan"))!.value, 600);
  assert.equal(rows.find((r) => r.label === "Leave it in savings")!.value, 300);
  assert.equal(rows.find((r) => r.label === "Invest it")!.value, 400);
});

test("performance counts only the accounts that could be split and says how many it left out", () => {
  const p = perf(ACCTS);
  assert.deepEqual([p.start, p.now, p.added, p.market, p.counted, p.skipped], [200, 300, 70, 30, 1, 1]);
  assert.ok(Math.abs(p.ret! - 30 / 270) < 1e-9);
  const s = perfSeries(ACCTS)!;
  assert.equal(s.value.length, 13);
  assert.equal(s.put[0], 200);
  assert.ok(Math.abs(s.put[12] - 270) < 1e-9);
  assert.equal(perfSeries([ACCTS[1]]), null);
});

test("holdings by fund sum across accounts; gain, cost and yield use only the holdings that have them", () => {
  const rows = holdingRows(ACCTS);
  const idx = rows.find((r) => r.key === "IDX")!;
  assert.equal(idx.value, 338);
  assert.equal(idx.gain, 29);
  assert.equal(idx.cost, 200);
  assert.equal(idx.costValue, 250);
  assert.equal(idx.earns, 11);
  assert.deepEqual(idx.where, [{ inv: 0, value: 250 }, { inv: 1, value: 88 }]);
  assert.ok(Math.abs(idx.fee! - 0.338) < 1e-9);
  assert.equal(rows.find((r) => r.key === "MM")!.gain, null);
  const t = typeRows(rows);
  assert.deepEqual(t.map((x) => x.name), ["US stock", "Bonds", "Cash"]);
  assert.equal(t[0].value, 338);
});

test("a holding gain from February reads as short history against a year-ago month in December", () => {
  assert.equal(shortHistory("2026-02-22", "2025-12"), true);
  assert.equal(shortHistory("2025-11-02", "2025-12"), false);
  assert.equal(shortHistory("", "2025-12"), false);
});

test("idle cash by account", () => {
  assert.deepEqual(idleCash(ACCTS), [{ inv: 1, amt: 12, pct: 12 }]);
});

test("milestones are the next round numbers the forecast reaches, with the month it first does", () => {
  const months = ["2027-01", "2027-02", "2027-03", "2027-04"];
  assert.deepEqual(milestones([900e3, 1.1e6, 1.6e6, 2.2e6], months, 950e3), [{ at: 1e6, month: "2027-02" }, { at: 1.5e6, month: "2027-03" }, { at: 2e6, month: "2027-04" }]);
  assert.deepEqual(milestones([900e3], months, 950e3), []);
});

test("projection columns are now, then the Decembers one, two, five and ten years out while the forecast reaches", () => {
  const path = (n: number): NetWorthPath => ({ hist_months: [], hist: [], months: Array.from({ length: n }, (_, i) => `${2027 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`), start: 0, base_groups: { "Real estate": Array(n).fill(10), "401(k)s": Array(n).fill(5), HSA: Array(n).fill(1) }, scenarios: [] });
  assert.deepEqual(projCols(path(120)).map((c) => c.label), ["Now", "Dec 2027", "Dec 2028", "Dec 2031", "Dec 2036"]);
  assert.deepEqual(projCols(path(30)).map((c) => c.label), ["Now", "Dec 2027", "Dec 2028"]);
  assert.deepEqual(projCols({ ...path(120), months: path(121).months.slice(1) }).map((c) => [c.label, c.idx]), [["Now", null], ["Dec 2027", 10], ["Dec 2028", 22], ["Dec 2031", 58], ["Dec 2036", 118]]);   // a file built in January
  const g = projGroups(path(120), 11);
  assert.deepEqual(g.find((x) => x.name === "Retirement and HSA"), { name: "Retirement and HSA", value: 6 });
  assert.equal(g.find((x) => x.name === "Property")!.value, 10);
});

test("a mortgage's reset month comes from its notes", () => {
  assert.equal(resetMonth(L("M", "Mortgages", "debt", 1, { detail: ["Original loan", "Rate 6.375%. It is fixed to about Mar 2032, then adjusts."] })), "Mar 2032");
  assert.equal(resetMonth(L("M", "Mortgages", "debt", 1)), null);
});

test("a holding's gain percent is over its start value, not value less gain (a buy does not shrink it)", () => {
  assert.equal(gainOn(10, 100), 0.1);
  assert.equal(gainOn(10, 0), null);
  assert.equal(gainOn(null, 100), null);
});

test("yield on equity is unknown, not the asset's own yield, when the loan's interest is unknown", () => {
  const lines = [L("Flat", "Real estate", "asset", 1000, { earns: 50, loan: "Flat loan" }), L("Flat loan", "Mortgages", "debt", 400, { earns: null })];
  assert.equal(yieldOf(lines[0], lines, "equity").pct, null);
  assert.equal(yieldOf(lines[0], lines, "value").pct, 0.05);
});

test("the performance chart counts the same accounts as the performance totals, or draws nothing", () => {
  const a = { kind: "A", n: 1, of: 1, value: 120, days_old: 1, stale: false, statement: false, cash_pct: 0, prior: 100, added: 10, market: 10, series: Array(13).fill(100), by_month: Array(12).fill(1) } as unknown as InvAccount;
  const b = { ...a, n: 2, series: [null, ...Array(12).fill(100)] } as unknown as InvAccount;
  assert.ok(perfSeries([a]));
  assert.equal(perfSeries([a, b]), null);
});

test("closesLabel names the day a contribution year's room closes, and is empty for an older file", () => {
  assert.equal(closesLabel("2027-04-15"), "closes Apr 15, 2027");
  assert.equal(closesLabel("2026-12-31"), "closes Dec 31, 2026");
  assert.equal(closesLabel(undefined), "");
  assert.equal(closesLabel("soon"), "");
});

test("with a new account, Wealth shows the desk's 12-month change, as Home does, and its pieces add up to it", () => {
  // 50 moved out of checking into an account opened this year; the home went up 20
  const lines = [L("Checking", "Cash", "asset", 40, { prior: 90 }), L("New brokerage", "Taxable and employer stock", "asset", 50, { prior: null }), L("Home", "Real estate", "asset", 500, { prior: 480 })];
  const t = totals(lines, 20), b = bridge(lines, [], 20);
  assert.deepEqual([t.change, t.ownsChange, t.owedChange], [20, 20, null]);
  assert.equal(t.pct, 20 / 570);
  assert.equal(b.change, 20);
  assert.deepEqual(b.items.map((x) => [x.key, x.amt]), [["homes", 20], ["cash", -50], ["new", 50]]);
  const off = bridge(lines, [], 23);                                      // the desk knows of something no line shows
  assert.equal(off.items.reduce((a, x) => a + x.amt, 0), 23);
  assert.deepEqual(bridge(LINES, ACCTS, 193), bridge(LINES, ACCTS));      // every account has a year-ago reading: nothing changes
  assert.equal(totals(LINES, 193).pct, totals(LINES).pct);
});
