import { test } from "node:test";
import assert from "node:assert/strict";
import { fmtK, shortDate, vsUsual, waterfallSteps } from "./moneyFormat.ts";

// Every figure here is invented.
const flow = { gross: 1000, taxes: 250, pretax_savings: 100, needs: 300, discretionary: 200, left: 150 };

test("fmtK uses short dollar forms", () => {
  assert.equal(fmtK(850), "$850");
  assert.equal(fmtK(12_340), "$12.3k");
  assert.equal(fmtK(12_000), "$12k");
  assert.equal(fmtK(123_400), "$123k");
  assert.equal(fmtK(1_250_000), "$1.3M");
  assert.equal(fmtK(-2_500), "-$2.5k");
  assert.equal(fmtK(null), "–");
});

test("a short date drops the year", () => { assert.equal(shortDate("2026-01-05"), "Jan 5"); });

test("waterfall steps down from gross", () => {
  const s = waterfallSteps(flow);
  assert.deepEqual(s.map((x) => x.from), [0, 750, 650, 350, 150, 0]);
});

test("health premiums step down like any other deduction and the steps still end at what is left", () => {
  const f = { gross: 1000, taxes: 250, pretax_savings: 100, health: 20, invest: 10, needs: 300, discretionary: 200, left: 140 };   // 1000-250-100-20-300-200 = 130, plus 10 reinvested = 140
  const s = waterfallSteps(f);
  assert.deepEqual(s.map((x) => x.key), ["gross", "taxes", "pretax_savings", "health", "needs", "discretionary", "left"]);
  assert.equal(s[s.length - 2].from, 130);
});

test("the desk's headline rate is used when present, and the mortgage principal is its own neutral step", () => {
  const f = { gross: 1000, taxes: 250, pretax_savings: 100, health: 20, needs: 300, discretionary: 200, left: 110, principal: 20, employer: 50, rate: 0.3333 };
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

test("a money axis covers the range in round steps, labelled just finely enough", async () => {
  const { axisMoney, niceTicks } = await import("./moneyFormat.ts");
  assert.deepEqual(niceTicks(0, 140000), [0, 50000, 100000, 150000]);
  assert.deepEqual(niceTicks(-4000, 9000), [-5000, 0, 5000, 10000]);
  assert.deepEqual([axisMoney(0, 5), axisMoney(50000, 50000), axisMoney(7050000, 50000), axisMoney(7100000, 50000), axisMoney(-2500, 2500)], ["$0", "$50k", "$7.05M", "$7.10M", "-$2.5k"]);
});

test("today is this device's day, also when it is already tomorrow in UTC", async () => {
  const { localDay } = await import("./moneyFormat.ts");
  assert.equal(localDay(new Date(2026, 11, 31, 23, 30)), "2026-12-31");
  assert.equal(localDay(new Date(2027, 0, 1, 0, 5)), "2027-01-01");
});
