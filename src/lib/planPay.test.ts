import { test } from "node:test";
import assert from "node:assert/strict";
import { candidates, isDone } from "./planPay.ts";
import type { Charge, ProjectLine, ProjectPlan } from "./moneyTypes.ts";

const line = (over: Partial<ProjectLine>): ProjectLine => ({ n: 0, label: "Work", date: "2027-01", amount: 1000, in: false, state: "quoted", remaining: 1000, late: false, ...over });
const charge = (i: string, v: string, a: number): Charge => ({ i, v, a, d: "2027-01-05", k: v.toLowerCase() });

test("done is what the desk says, and nothing left on an older file", () => {
  assert.equal(isDone(line({ done: true, remaining: 0 })), true);
  assert.equal(isDone(line({ done: false, remaining: 0 })), false);
  assert.equal(isDone(line({ remaining: 0 })), true);
  assert.equal(isDone(line({ remaining: 0, amount: 0 })), false);
});

test("charges to pick from: the project's own first, then the nearest amounts, never one already counted", () => {
  const paid = line({ n: 1, done: true, remaining: 0, by: [{ i: "used", v: "Acme", a: 1000, d: "2027-01-02" }] });
  const open = line({});
  const plan = { lines: [paid, open], other: [{ i: "mine", v: "Dump Run", a: 85, d: "2027-01-03" }] } as unknown as ProjectPlan;
  const all = [charge("used", "Acme", 1000), charge("far", "Grocer", 120), charge("near", "Bolt", 990), charge("mine", "Dump Run", 85), charge("back", "Refund", -5)];
  assert.deepEqual(candidates(plan, open, all, "", "2027-01-10").map((c) => c.i), ["mine", "near", "far"]);
  assert.deepEqual(candidates(plan, open, all, "bolt", "2027-01-10").map((c) => c.i), ["near"]);
  assert.deepEqual(candidates(plan, open, all, "$990", "2027-01-10").map((c) => c.i), ["near"]);
});

test("only recent charges are offered until something is typed, and a Zelle says who", () => {
  const open = line({}), plan = { lines: [open] } as unknown as ProjectPlan;
  const all: Charge[] = [{ ...charge("old", "Bolt", 1000), d: "2026-02-01" }, { ...charge("z", "Zelle Payment To", 50), w: "Jo Roe" }, charge("new", "Grocer", 20)];
  assert.deepEqual(candidates(plan, open, all, "", "2027-01-10").map((c) => c.i).sort(), ["new", "z"]);
  assert.deepEqual(candidates(plan, open, all, "bolt", "2027-01-10").map((c) => c.i), ["old"]);
  assert.deepEqual(candidates(plan, open, all, "roe", "2027-01-10").map((c) => c.v), ["Zelle to Jo Roe"]);
});
