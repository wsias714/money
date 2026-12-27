import { test } from "node:test";
import assert from "node:assert/strict";
import { donutSlices, savingsWindow, recentDays } from "./homeView.ts";
import { recentPlansWithin } from "./moneyEngine.ts";
import type { MoneyFile } from "./moneyTypes.ts";

const part = (name: string, m3: number, m12: number) => ({ name, m3, m12, t3: m3, t12: m12 });
const m = { savings_review: { composition: {
  needs: [part("Mortgage", 100, 90), part("House", 50, 40), part("Other", 1, 1)],
  disc: [part("Travel", 30, 20), part("Clothing", 10, 10), part("Nothing", 0, 0)],
} } } as unknown as MoneyFile;

test("donut names the biggest and folds the rest, with an existing Other, into one", () => {
  const got = donutSlices(m, "90", false, 2)!;
  assert.deepEqual(got.slices.map((s) => [s.name, s.value]), [["Mortgage", 300], ["House", 150], ["Other", 123]]);
  assert.equal(got.total, 573);
  assert.deepEqual(got.slices[2].parts.map((p) => p.name), ["Travel", "Clothing", "Other"]);
});

test("donut can leave out the fixed payments, and has no 30 days without the desk's window", () => {
  assert.equal(donutSlices(m, "365", true)!.slices[0].name, "House");
  assert.equal(donutSlices(m, "30", false), null);
});

test("savings rate sums before dividing", () => {
  const row = (month: string, saved: number, den: number) => ({ month, saved, den, lump: false });
  const got = savingsWindow([row("2030-01", 0, 100), row("2030-02", 10, 100), row("2030-03", 10, 100), row("2030-04", 40, 200)] as never)!;
  assert.equal(got.rate3, 0.15);
  assert.equal(got.rate12, 0.12);
  assert.deepEqual(got.months.map((x) => x.last3), [false, true, true, true]);
  assert.equal(savingsWindow([]), null);
});

test("recent days counts back from the newest charge and drops transfers", () => {
  const rows = [{ date: "2030-01-02", category: "Food" }, { date: "2030-01-09", category: "Food" }, { date: "2030-01-08", category: "Transfer" }, { date: "2030-01-03", category: "Gas" }];
  assert.deepEqual(recentDays(rows, "2030-01-05").map((r) => r.date), ["2030-01-09", "2030-01-03"]);
});

test("plan changes last by the hour, newest first", () => {
  const file = { project_plans: [{ id: "old", updated_at: "2030-01-01T11:00:00Z" }, { id: "a", updated_at: "2030-01-02T12:00:00Z" }, { id: "b", updated_at: "2030-01-03T10:00:00Z" }] } as unknown as MoneyFile;
  assert.deepEqual(recentPlansWithin(file, new Date("2030-01-03T12:00:00Z"), 48).map((p) => p.id), ["b", "a"]);
  assert.deepEqual(recentPlansWithin({} as MoneyFile, new Date()), []);
});

test("3 and 12 months are the desk's averages, refunds taken off, with the charges of the monthly windows", () => {
  // a 1,000 gift bought in November and returned in December: the desk's December window holds nothing for it, its average holds the refund
  const w = (from: string, a: number) => ({ from, to: from, rows: a > 0 ? [{ name: "Gifts", a, rows: [{ d: from, a, v: "x" }] }] : [] });
  const prior = Array.from({ length: 12 }, (_, i) => w(`2029-${String(i + 1).padStart(2, "0")}-01`, i === 10 ? 1000 : i === 11 ? 0 : 100));
  const file = { savings_review: { composition: { needs: [], disc: [part("Gifts", 200 / 3, 1100 / 12)], months: { year: 2030, prior, current: [w("2030-01-01", 5)] } } } } as unknown as MoneyFile;
  const three = donutSlices(file, "90", false)!, year = donutSlices(file, "365", false)!;
  assert.equal(Math.round(three.total), 200);
  assert.equal(Math.round(year.total), 1100);
  assert.deepEqual([three.slices[0].charges.length, year.slices[0].charges.length], [2, 11]);
});

test("a category with more money back than spent comes off the total and is named, never drawn as a slice", () => {
  const charge = [{ d: "2030-01-09", a: -60, v: "x" }];
  const file = { savings_review: { composition: { needs: [part("House", 100, 100)], disc: [part("Gifts", -20, 5)],
    d30: { from: "2030-01-01", to: "2030-01-30", rows: [{ name: "House", a: 100, rows: [] }, { name: "Gifts", a: -60, rows: charge }] } } } } as unknown as MoneyFile;
  const month = donutSlices(file, "30", false)!;
  assert.equal(month.total, 40);                                                            // the desk's rows added up
  assert.deepEqual(month.slices.map((s) => [s.name, s.value]), [["House", 100], ["Money back", -60]]);
  assert.deepEqual(month.slices[1].parts, [{ name: "Gifts", value: -60, charges: charge }]);
  assert.equal(donutSlices(file, "90", false)!.total, 240);
  assert.deepEqual(donutSlices(file, "365", false)!.slices.map((s) => s.name), ["House", "Gifts"]);
});
