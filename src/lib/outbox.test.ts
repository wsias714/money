import { test } from "node:test";
import assert from "node:assert/strict";
import { overlay, outState, settle, takeOld, type OutItem } from "./outbox.ts";
import { moneyBill, moneyGroup, moneyLink, moneyTxnNote } from "./inbox.ts";

const rows: Record<string, { date: string; merchant: string; amount: number }> = { a: { date: "2026-12-20", merchant: "Lumber Yard", amount: 90 }, b: { date: "2026-12-21", merchant: "Paint Shop", amount: 10 } };
const find = (id: string) => rows[id];
const data = { available: true, links: { targets: [{ key: "deck", label: "Deck" }], suggested: {}, linked: {}, spent: [], notes: {} } } as never;
const item = (p: OutItem["p"], extra: Partial<OutItem> = {}): OutItem => ({ p, at: 1000, ...extra });

test("edits on their way show at once: project totals, a new group, a note, a bill", () => {
  const out = overlay(data, [item(moneyLink("a", "deck")), item(moneyGroup("b", "Garden")), item(moneyTxnNote("a", "boards")), item(moneyBill("a", "monthly"))], find);
  assert.deepEqual(out.links!.spent.map((s) => [s.key, s.n, s.amount]), [["deck", 1, 90], ["new:garden", 1, 10]]);
  assert.equal(out.links!.notes!.a, "boards");
  assert.equal(out.bill_flags!.a, "monthly");
  const undone = overlay(data, [item(moneyLink("a", "deck")), item(moneyLink("a", "deck", true))], find);
  assert.deepEqual([undone.links!.linked, undone.links!.spent[0].amount], [{}, 0]);
  assert.equal(overlay(data, [item(moneyLink("a", "deck"), { done: 2 })], find), data);
});

test("the desk's word settles an edit; a refused one stays until dismissed; old finished ones go", () => {
  const a = item(moneyLink("a", "deck"), { up: 1000 }), b = item(moneyBill("a", "monthly"), { up: 1000 }), c = item(moneyBill("b", ""));
  const got = settle([a, b, c], { applied: [a.p.id], dropped: [b.p.id] }, 2000);
  assert.deepEqual(got.map(outState), ["done", "failed", "here"]);
  assert.deepEqual(settle(got, {}, 2000 + 2 * 86_400_000).map(outState), ["failed", "here"]);
  assert.equal(settle(got, {}, 2000), got);
});

test("edits left under the queue name the Bench app also uses move here; its own taps stay", () => {
  const money = { p: { id: "m1", kind: "money_ok" }, at: 1 }, bench = { p: { id: "b1", kind: "row_done" }, at: 2, marks: [], drafts: [] };
  const got = takeOld(JSON.stringify([money, bench]));
  assert.deepEqual(got.mine, [money] as unknown as OutItem[]);
  assert.deepEqual(JSON.parse(got.left), [bench]);
  assert.equal(takeOld(JSON.stringify([money])).left, "");
  assert.deepEqual(takeOld("junk"), { mine: [], left: "" });
});
