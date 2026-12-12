import { test } from "node:test";
import assert from "node:assert/strict";
import { editProblem, lineEdits } from "./moneyPlanEdit.ts";

test("a plan edit sends numbers, names only new lines, and catches a figure out of order", () => {
  const row = { n: 0, label: "Deposit", date: "2030-02", amount: "100", low: "80", high: "150", state: "quoted" };
  const added = { label: " Extra ", date: "2030-03", amount: "10", low: "10", high: "10", state: "estimate" };
  const sent = lineEdits([row, added]);
  assert.deepEqual(sent[0], { n: 0, date: "2030-02", amount: 100, low: 80, high: 150, state: "quoted" });
  assert.equal(sent[1].label, "Extra");
  assert.equal(editProblem("active", sent), "");
  assert.match(editProblem("active", lineEdits([{ ...row, low: "120" }])), /low cannot be above/);
  assert.match(editProblem("active", lineEdits([{ ...row, high: "" }])), /needs low, likely and high/);
});
