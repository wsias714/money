import { test } from "node:test";
import assert from "node:assert/strict";
import { splitDetail } from "./moneySplit.ts";

test("a split row lists its payments for the months averaged, one-off pay months left out when typical", () => {
  const m = { savings_review: { monthly: [{ month: "2030-01", lump: false }, { month: "2030-02", lump: true }, { month: "2030-03", lump: false }],
    composition: { rows: [{ d: "2030-01-01", a: -40, v: "adj", c: "adjustment", s: "Car" }] } },
    spend: { charges: [{ d: "2030-01-05", a: 100, v: "Shop", s: "Car", b: "Personal" }, { d: "2030-02-05", a: 70, v: "Shop", s: "Car", b: "Personal" },
      { d: "2030-03-05", a: 10, v: "Rental", s: "Car", b: "AWT" }] } } as never;
  const t = splitDetail(m, "Car", "12m", true);
  assert.deepEqual(t.months, ["2030-01", "2030-03"]);
  assert.equal(t.total, 60);
  assert.equal(splitDetail(m, "Car", "12m", false).total, 130);
});
