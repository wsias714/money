import { test } from "node:test";
import assert from "node:assert/strict";
import { moneyHome, moneyGroup, moneyGroupDelete, moneyGroupRename, moneyTxnNote, moneyNote, moneyOk, moneyTaxDoc, moneyTaxPayment, moneyTaxRemove, moneyStep, moneyTaxStub, moneyUnrule, sendNoteToInbox, sendTaxDocToInbox, isWaiting, merchantKey, moneyLink, moneyRecat, moneyUndo, pruneSent, sendToInbox, selectedLinkTarget } from "./inbox.ts";
import type { Remote } from "./remote.ts";

const now = new Date("2026-10-28T20:00:00Z");
const ID = "11111111-2222-3333-4444-555555555555";

test("sendToInbox creates one new file named by the payload id, under inbox/", async () => {
  const calls: [string, string][] = [];
  const remote: Remote = { read: async () => null, create: async (p, t) => { calls.push([p, t]); } };
  const p = moneyOk("example shop", true, now, ID);
  assert.equal(await sendToInbox(remote, p), `/inbox/${ID}.json`);
  assert.equal(calls.length, 1);
  assert.deepEqual(JSON.parse(calls[0][1]), p);
});

test("sent markers expire so a rejected answer can be retried", () => {
  const t = Date.parse("2026-10-28T20:00:00Z");
  const k = "set1";
  assert.equal(isWaiting({ [k]: t }, k, t + 60_000), true);
  assert.equal(isWaiting({ [k]: t }, k, t + 4 * 3600_000), false);
  assert.deepEqual(pruneSent({ a: t, b: t - 5 * 3600_000 }, t), { a: t });
});

test("money category edits and undo use exact inbox payloads", () => {
  assert.deepEqual(moneyRecat("a1b2c3d4e5", "Daily", "Meals", false, now, ID),
    { v: 1, id: ID, created: "2026-10-28T20:00:00.000Z", kind: "money_recat", txn: "a1b2c3d4e5", bucket: "Daily", category: "Meals" });
  assert.deepEqual(moneyUndo("a1b2c3d4e5", now, ID),
    { v: 1, id: ID, created: "2026-10-28T20:00:00.000Z", kind: "money_recat", txn: "a1b2c3d4e5", undo: true });
});

test("moneyOk carries a normalized merchant key and supports undo", () => {
  assert.deepEqual(moneyOk(" Example Shop ", true, now, ID), { v: 1, id: ID, created: "2026-10-28T20:00:00.000Z", kind: "money_ok", merchant: "example shop", normal: true });
  assert.equal((moneyOk("example shop", false, now, ID) as { normal: boolean }).normal, false);
});

test("a note with photos uploads the photos first, then the note, and refuses a count that does not match", async () => {
  const calls: string[] = [];
  const remote: Remote = { read: async () => null, create: async (p) => { calls.push(p); }, createBlob: async (p) => { calls.push(p); } };
  const p = moneyNote({ nkind: "donation", bucket: "Personal", date: "2026-12-06", text: "  Goodwill  ", amount: 240, miles: null, photos: 2 }, now, ID);
  assert.deepEqual(p, { v: 1, id: ID, created: "2026-10-28T20:00:00.000Z", kind: "money_note", nkind: "donation", bucket: "Personal", date: "2026-12-06", text: "Goodwill", amount: 240, miles: null, photos: 2 });
  await sendNoteToInbox(remote, p, [new Blob(["a"]), new Blob(["b"])]);
  assert.deepEqual(calls, [`/inbox/files/${ID}-1.jpg`, `/inbox/files/${ID}-2.jpg`, `/inbox/${ID}.json`]);
  await assert.rejects(sendNoteToInbox(remote, p, [new Blob(["a"])]));
  assert.equal(moneyNote({ nkind: "note", bucket: "AWT", date: "2026-12-06", text: "x", amount: null, miles: null, photos: 9 }, now, ID).photos === 4, true);
});

test("moneyLink names the row by its opaque id and the project by its key", () => {
  assert.deepEqual(moneyLink("a1b2c3d4e5", "garage", false, now, ID), { v: 1, id: ID, created: "2026-10-28T20:00:00.000Z", kind: "money_link", txn: "a1b2c3d4e5", target: "garage", undo: false });
  assert.equal(moneyLink("a1b2c3d4e5", "leak", true, now, ID).undo, true);
});

test("moneyGroup and moneyTxnNote are money_link messages with a label or a note instead of a target", () => {
  assert.deepEqual(moneyGroup("a1b2c3d4e5", "  Disneyland   trip ", now, ID), { v: 1, id: ID, created: "2026-10-28T20:00:00.000Z", kind: "money_link", txn: "a1b2c3d4e5", label: "Disneyland trip" });
  assert.deepEqual(moneyTxnNote("a1b2c3d4e5", " dinner ", now, ID), { v: 1, id: ID, created: "2026-10-28T20:00:00.000Z", kind: "money_link", txn: "a1b2c3d4e5", note: "dinner" });
  assert.equal(moneyTxnNote("a1b2c3d4e5", "", now, ID).note, "");
});

test("moneyRecat carries rule only when asked", () => {
  assert.equal("rule" in moneyRecat("a1b2c3d4e5", "Daily", "Meals", false, now, ID), false);
  assert.equal((moneyRecat("a1b2c3d4e5", "Daily", "Meals", true, now, ID) as { rule?: boolean }).rule, true);
});
test("merchantKey drops order numbers and keeps the first three words, as the desk does", () => {
  assert.equal(merchantKey("Sprouts Farmers Mkt #1234 Irvine"), "sprouts farmers mkt");
  assert.equal(merchantKey("Amazon.com*it4nf9bu3"), "amazon");
  assert.equal(merchantKey("SQ *Coffee Bar 123"), "coffee bar");
});

test("a pending group selection stays visible until the desk snapshot catches up", () => {
  assert.equal(selectedLinkTarget(undefined, "disneyland-trip"), "disneyland-trip");
  assert.equal(selectedLinkTarget("garage", null), "garage");
  assert.equal(selectedLinkTarget("garage", "disneyland-trip"), "disneyland-trip");
});

test("a tax document is uploaded first and the request that names it second", async () => {
  const calls: string[] = [];
  const remote: Remote = { read: async () => null, create: async (p) => { calls.push(p); }, createBlob: async (p) => { calls.push(p); } };
  const p = moneyTaxDoc({ year: 2026, doc: "w2_wade", name: "  scan 12  ", ext: "pdf" }, new Date("2026-12-07T10:00:00Z"), ID);
  assert.equal(p.kind === "money_taxdoc" && p.name, "scan 12");
  await sendTaxDocToInbox(remote, p, new Blob(["%PDF"]));
  assert.deepEqual(calls, [`/inbox/files/${ID}.pdf`, `/inbox/${ID}.json`]);
  await assert.rejects(sendTaxDocToInbox(remote, moneyNote({ nkind: "note", bucket: "Personal", date: "2026-12-07", text: "x", amount: null, miles: null, photos: 0 }), new Blob(["x"])));
});

test("moneyUnrule names the merchant rule key and whether to put its changes back", () => {
  assert.deepEqual(moneyUnrule("sprouts farmers mkt", true, now, ID), { v: 1, id: ID, created: "2026-10-28T20:00:00.000Z", kind: "money_unrule", key: "sprouts farmers mkt", revert: true });
  assert.equal(moneyUnrule("sprouts farmers mkt", false, now, ID).revert, false);
});

test("moneyGroupRename and moneyGroupDelete are money_group messages", () => {
  assert.deepEqual(moneyGroupRename("trip", "  Disney   2026 ", now, ID), { v: 1, id: ID, created: "2026-10-28T20:00:00.000Z", kind: "money_group", group: "trip", label: "Disney 2026" });
  assert.deepEqual(moneyGroupDelete("trip", now, ID), { v: 1, id: ID, created: "2026-10-28T20:00:00.000Z", kind: "money_group", group: "trip", delete: true });
});

test("tax stubs, estimated payments and removal use the money_taxpaid inbox kind", () => {
  assert.deepEqual(moneyTaxStub({ who: "julie", as_of: "2026-12-01", fed_ytd: 1200, ca_ytd: 450, fed_period: 100 }, now, ID),
    { v: 1, id: ID, created: now.toISOString(), kind: "money_taxpaid", op: "stub", stub: { who: "julie", as_of: "2026-12-01", fed_ytd: 1200, ca_ytd: 450, fed_period: 100 } });
  assert.deepEqual(moneyTaxPayment({ date: "2026-09-15", jurisdiction: "ca", tax_year: 2026, amount: 250 }, now, ID),
    { v: 1, id: ID, created: now.toISOString(), kind: "money_taxpaid", op: "payment", payment: { date: "2026-09-15", jurisdiction: "ca", tax_year: 2026, amount: 250 } });
  assert.equal(moneyTaxRemove("entry-id", now, ID).kind, "money_taxpaid");
});

test("moneyStep names the tax list's year, the row and whether it is done", () => {
  assert.deepEqual(moneyStep(2030, "kid", true, now, ID), { v: 1, id: ID, created: now.toISOString(), kind: "money_step", year: 2030, step: "kid", done: true });
  assert.equal((moneyStep(2030, "kid", false, now, ID) as { done: boolean }).done, false);
});

test("moneyHome carries the home id, the value in whole dollars and where it was read", () => {
  assert.deepEqual(moneyHome("eucalyptus", 1483300.4, "Zillow", now, ID), { v: 1, id: ID, created: "2026-10-28T20:00:00.000Z", kind: "money_home", home: "eucalyptus", value: 1483300, source: "Zillow" });
});
