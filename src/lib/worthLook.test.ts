import { test } from "node:test";
import assert from "node:assert/strict";
import { worthLook } from "./worthLook.ts";

const input = {
  checks: [{ level: "warn", kind: "cash", text: "a" }, { level: "warn", kind: "cash", text: "b" }, { level: "warn", kind: "concentration", text: "Fund A in plan is 50%" },
    { level: "warn", kind: "data", text: "HSA: no itemized positions at all" }, { level: "info", kind: "tax", text: "c" }],
  idle: { n: 2, total: 900 }, holdings: [{ key: "fa", name: "Fund A", value: 50 }], total: 100,
  flags: [{ id: "cash:1", text: "x" }, { id: "mix:Bonds", text: "Bonds: 6 points under target" }], old: [], money: (n: number) => `$${n}`,
};

test("one sentence per matter, three at most, a dismissed one makes room", () => {
  const got = worthLook(input);
  assert.deepEqual(got.map((l) => [l.id, l.open]), [["cash:2", "idle"], ["conc:fa", "fund:fa"], ["mix:Bonds", "#mix"]]);
  assert.equal(got[0].text, "$900 is sitting in cash in 2 investment accounts.");
  assert.equal(got[1].text, "Fund A is 50% of everything invested.");
  assert.deepEqual(worthLook(input, ["cash:2"]).map((l) => l.id), ["conc:fa", "mix:Bonds", "bare:1"]);
});
