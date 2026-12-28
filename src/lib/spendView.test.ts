import { test } from "node:test";
import assert from "node:assert/strict";
import { monthView, yearView, offPlan, comingUp, findMerchants, typicalMonths , monthCategories } from "./spendView.ts";
import type { MoneyFile } from "./moneyTypes.ts";

// Every figure here is invented.
const win = (ym: string, to: string, rows: [string, number, string?][]) => ({ from: `${ym}-01`, to, rows: rows.map(([name, a, v]) => ({ name, a, rows: [{ d: to, a, v: v ?? name }] })) });
const prior = Array.from({ length: 12 }, (_, i) => win(`2029-${String(i + 1).padStart(2, "0")}`, `2029-${String(i + 1).padStart(2, "0")}-28`, [["House", i === 2 ? 60000 : 1000], ["Travel", 100]]));
const current = [win("2030-01", "2030-01-31", [["House", 1000], ["Travel", 2000, "Big Air"]]), win("2030-02", "2030-02-14", [["House", 500]])];
const m = { spend: { lines: [{ key: "travel", name: "Travel" }] }, savings_review: { composition: { months: { year: 2030, prior, current } } } } as unknown as MoneyFile;

test("a one-off month is left out of the default target", () => {
  assert.deepEqual(typicalMonths([10, 10, 9000, 10]), [10, 10, 10, 10]);
  const house = yearView(m)!.categories.find((c) => c.name === "House")!;
  assert.equal(house.target, 12000);
  assert.equal(house.oneOff, 59000);
  assert.equal(house.expected, 1500);        // January, plus half of February
  assert.equal(house.diff, 0);
});

test("a budget beats last year, and off plan names what runs over", () => {
  const view = yearView(m, { travel: 1200 })!;
  const travel = view.categories.find((c) => c.name === "Travel")!;
  assert.equal(travel.source, "budget");
  assert.equal(travel.expected, 150);        // a month and a half of a 100 month
  assert.deepEqual(offPlan(view.categories).map((c) => c.name), ["Travel"]);
  assert.equal(yearView({ spend: { lines: [] } } as unknown as MoneyFile), null);
});

test("the month in progress is held to its own share of the plan", () => {
  assert.deepEqual(monthView(m), { month: "2030-02", through: "2030-02-14", spent: 500, target: 1100, expected: 550, movers: [] });
  assert.equal(monthView(m, { travel: 2400 })!.target, 1200);
  assert.equal(monthView({ spend: { lines: [] } } as unknown as MoneyFile), null);
});

test("coming up: plan payments, tax and rarer bills in the window; monthly bills apart", () => {
  const file = {
    project_plans: [{ name: "Roof", status: "active", lines: [{ label: "deposit", date: "2030-03", remaining: 5, in: false, late: false, state: "estimate" }, { label: "later", date: "2030-12", remaining: 5, in: false, late: false, state: "estimate" }] },
      { name: "Maybe", status: "idea", lines: [{ label: "x", date: "2030-03", remaining: 9, in: false }] }],
    bills: [{ date: "2030-04-15", name: "Estimated tax", amount: 7, kind: "tax" }],
    recurring: [{ name: "Gym", cadence: "monthly", per_month: 3, amount: 3, next: "2030-03-01", last: "" }, { name: "Insurance", cadence: "yearly", per_month: 1, amount: 12, next: "2030-03-20", last: "" }],
  } as unknown as MoneyFile;
  const got = comingUp(file, "2030-02-14");
  assert.deepEqual(got.items.map((x) => x.name), ["Roof: deposit", "Insurance", "Estimated tax"]);
  assert.deepEqual(got.monthly.map((x) => x.name), ["Gym"]);
});

test("merchant search spans both years", () => {
  const got = findMerchants(m, "big");
  assert.equal(got[0].name, "Big Air");
  assert.equal(got[0].total, 2000);
  assert.deepEqual(findMerchants(m, "b"), []);
});

test("the mortgage is planned at its usual payment, not last year's part total", () => {
  const months = Array.from({ length: 12 }, (_, i) => win(`2029-${String(i + 1).padStart(2, "0")}`, `2029-${String(i + 1).padStart(2, "0")}-28`, i < 3 ? [] : [["Mortgage", 500]]));
  const file = { spend: { lines: [] }, savings_review: { composition: { months: { year: 2030, prior: months, current: [win("2030-01", "2030-01-31", [["Mortgage", 500]])] } } } } as unknown as MoneyFile;
  const got = yearView(file)!.categories[0];
  assert.deepEqual([got.source, got.target, got.diff], ["usual payment", 6000, 0]);
});

test("a loan paid on the 2nd is on plan that day, not a month ahead", () => {
  const months = Array.from({ length: 12 }, (_, i) => win(`2029-${String(i + 1).padStart(2, "0")}`, `2029-${String(i + 1).padStart(2, "0")}-28`, [["Mortgage", 6000]]));
  const file = { spend: { lines: [] }, savings_review: { composition: { months: { year: 2030, prior: months, current: [win("2030-01", "2030-01-02", [["Mortgage", 6000]])] } } } } as unknown as MoneyFile;
  const got = yearView(file)!;
  assert.equal(got.categories[0].diff, 0);
  assert.deepEqual(offPlan(got.categories), []);
});

test("monthCategories: a month against the same month last year, or a budget, and no target before the data", () => {
  const w = (ym: string, rows: Record<string, number>) => ({ from: `${ym}-01`, to: `${ym}-20`, rows: Object.entries(rows).map(([name, a]) => ({ name, a, rows: [] })) });
  const prior = Array.from({ length: 12 }, (_, i) => w(`2025-${String(i + 1).padStart(2, "0")}`, { Food: 100, Toys: 40 }));
  const m = { spend: { lines: [{ name: "Toys", key: "toys" }] }, savings_review: { composition: { months: { year: 2026, prior, current: [w("2026-01", { Food: 150 })] } } } } as never;
  const now = monthCategories(m, 12, { toys: 120 })!;
  assert.equal(now.open, true);
  assert.deepEqual(now.categories.map((c) => [c.name, c.spent, c.target]), [["Food", 150, 100], ["Toys", 0, 10]]);
  assert.equal(monthCategories(m, 0)!.target, null);
  assert.equal(monthCategories(m, 99), null);
});

test("a category below zero counts in the year, the month and the month's list alike", () => {
  const file = (current: ReturnType<typeof win>[]) => ({ spend: { lines: [] }, savings_review: { composition: { months: { year: 2030, prior, current } } } }) as unknown as MoneyFile;
  const sum = (ws: ReturnType<typeof win>[]) => ws.flatMap((w) => w.rows).reduce((t, r) => t + r.a, 0);
  // Gifts were bought last year and returned this January; Toys came in January and went back in February
  const ws = [win("2030-01", "2030-01-31", [["House", 1000], ["Gifts", -900], ["Toys", 80]]), win("2030-02", "2030-02-14", [["House", 500], ["Toys", -80]])], m = file(ws);
  assert.equal(yearView(m)!.spent, sum(ws));
  assert.equal(yearView(m)!.categories.at(-1)!.name, "Gifts");
  assert.equal(monthView(m)!.spent, sum(ws.slice(1)));
  assert.equal(monthCategories(m, 13)!.spent, sum(ws.slice(1)));
  assert.equal(monthCategories(m, 12)!.spent, sum(ws.slice(0, 1)));
  const jan1 = file([win("2030-01", "2030-01-01", [["Gifts", -900]])]);
  assert.deepEqual([yearView(jan1)!.spent, monthView(jan1)!.spent], [-900, -900]);
});

test("a refund last year comes off the month it was spent in, so no month is planned below zero", () => {
  assert.deepEqual(typicalMonths([100, 1000, -900, 100]), [100, 100, 0, 100]);
  assert.deepEqual(typicalMonths([100, 9000, -200, -8800, 100]), [100, 0, 0, 0, 100]);   // bought and sent back: no one-off, and no plan to be paid again
  assert.deepEqual(typicalMonths([-50, 100, 100]), [0, 100, 100]);                       // its purchase is before the data
});
