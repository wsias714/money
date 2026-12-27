import test from "node:test";
import assert from "node:assert/strict";
import { NO_WORD_MS } from "./waiting.ts";
import { plansWaiting, prunePlans, rememberPlan, withPendingPlans } from "./planPending.ts";
import type { MoneyFile, ProjectPlan } from "./moneyTypes.ts";

const T = 1_000_000;
const plan = (id: string, token: string, status = "idea") => ({ id, token, status, name: id, lines: [] }) as unknown as ProjectPlan;
const file = (...plans: ProjectPlan[]) => ({ project_plans: plans }) as unknown as MoneyFile;

test("a plan made active shows active, and is marked sent, until the file moves", () => {
  const m = file(plan("trip", "t1"), plan("gym", "g1"));
  const map = rememberPlan({}, m.project_plans![0], "active", T);
  const shown = withPendingPlans(m, map, T + 60_000).project_plans!;
  assert.deepEqual(shown.map((p) => [p.id, p.status, !!p.sent]), [["trip", "active", true], ["gym", "idea", false]]);
  assert.equal(plansWaiting(m, map, T + 60_000), true);
  assert.equal(m.project_plans![0].status, "idea");        // the file itself is untouched
});

test("believes the file once the plan has a new token, whatever its status", () => {
  const map = rememberPlan({}, plan("trip", "t1"), "active", T);
  const m = file(plan("trip", "t2", "idea"));
  assert.equal(withPendingPlans(m, map, T + 1), m);
  assert.equal(plansWaiting(m, map, T + 1), false);
});

test("stops after four days without word, and needs a token", () => {
  const map = rememberPlan({}, plan("trip", "t1"), "active", T);
  const m = file(plan("trip", "t1"));
  assert.equal(withPendingPlans(m, map, T + NO_WORD_MS + 1), m);
  assert.deepEqual(prunePlans(map, T + NO_WORD_MS + 1), {});
  assert.deepEqual(rememberPlan({}, { ...plan("old", ""), token: undefined }, "active", T), {});
});
