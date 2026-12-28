import assert from "node:assert/strict";
import { test } from "node:test";
import { paySplit, timeline } from "./pictures.ts";
import type { MoneyFile, ProjectPlan } from "./moneyTypes.ts";

// every figure here is made up
test("the pay split adds back to the whole, needs and taxes counting as promised", () => {
  const rows = ["2026-09", "2026-10", "2026-11"].map((month) => ({ month, den: 1000, saved: 200, taxes: 300 }));
  const m = { savings_review: { monthly: rows }, monthly: rows.map((r) => ({ month: r.month, needs: 300, choices: 100 })) } as unknown as MoneyFile;
  const s = paySplit(m, 25)!;
  assert.deepEqual([s.saved, s.spent, s.promised, s.total, s.target, s.byNeeds], [200, 125, 675, 1000, 250, true]);
  const bare = paySplit({ savings_review: { monthly: rows } } as unknown as MoneyFile, 25)!;
  assert.deepEqual([bare.spent, bare.promised, bare.byNeeds], [500, 300, false]);
});

test("a timeline dot splits paid from still to pay; a late payment moves to this month; ideas are left out", () => {
  const line = (date: string, amount: number, remaining: number, late = false) => ({ date, amount, remaining, late, in: false, label: "x" });
  const plans = [{ id: "a", name: "Deck", status: "active", lines: [line("2026-12", 100, 40), line("2027-03", 500, 500), line("2026-11", 7, 7, true)] },
    { id: "b", name: "Maybe", status: "idea", lines: [line("2027-01", 9, 9)] }] as unknown as ProjectPlan[];
  const t = timeline(plans, "2026-12-27");
  assert.deepEqual(t.rows.map((r) => r.id), ["a"]);
  assert.deepEqual(t.rows[0].dots, [{ month: "2026-12", paid: 60, due: 47, late: true }, { month: "2027-03", paid: 0, due: 500, late: false }]);
  assert.deepEqual([t.months[0], t.months.at(-1), t.max], ["2026-12", "2027-04", 500]);
});
