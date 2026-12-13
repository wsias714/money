/* What the phone writes: one new inbox/<uuid>.json per answer. Bench's inbox pass checks it against a
   strict schema (these exact fields) and applies it through its own TWM write functions. Pure helpers,
   so they are testable under node. */
import type { Remote } from "./remote.ts";
import type { PlanState } from "./moneyTypes.ts";

/** The only folder the phone ever writes into. */
export const INBOX_DIR = "/inbox";

export type Payload =
  | { v: 1; id: string; kind: "twm_queue"; created: string; qid: string; answer: string }
  | { v: 1; id: string; kind: "twm_queue"; created: string; qid: string; accept_default: true }
  | { v: 1; id: string; kind: "twm_feedback"; created: string; file: string; where: string; item: string; text: string }
  | { v: 1; id: string; kind: "lp_pick"; created: string; lp: string; key: string; picked: boolean }
  | { v: 1; id: string; kind: "lp_submit"; created: string; lp: string; plan_hash: string }
  | { v: 1; id: string; kind: "hs_attach"; created: string; file: string; entry: string }
  | { v: 1; id: string; kind: "twm_desk"; created: string; set: string; answers: Record<string, { choice: string; note: string }> }
  | { v: 1; id: string; kind: "item_note"; created: string; item: string; text: string }
  | { v: 1; id: string; kind: "need_act"; created: string; card: string; action: "approve" | "deny" | "answer"; note: string; fp: string }
  | { v: 1; id: string; kind: "feedback"; created: string; app: "money"; fkind: "bug" | "idea" | "other"; fversion: string; text: string }
  | { v: 1; id: string; kind: "money_recat"; created: string; txn: string; bucket: string; category: string; rule?: true }
  | { v: 1; id: string; kind: "money_recat"; created: string; txn: string; undo: true }
  | { v: 1; id: string; kind: "money_bill"; created: string; txn: string; cadence: BillCadence | "" }   // "" takes the mark off
  | { v: 1; id: string; kind: "money_ok"; created: string; merchant: string; normal: boolean }
  | { v: 1; id: string; kind: "money_link"; created: string; txn: string; target: string; undo: boolean }
  | { v: 1; id: string; kind: "money_link"; created: string; txn: string; label: string }     // a new group, made and linked
  | { v: 1; id: string; kind: "money_link"; created: string; txn: string; note: string }
  | { v: 1; id: string; kind: "money_group"; created: string; group: string; label: string }   // rename a group made on the phone
  | { v: 1; id: string; kind: "money_group"; created: string; group: string; delete: true }    // delete it (its charges are unlinked)      // the row's note ("" clears it)
  | { v: 1; id: string; kind: "money_home"; created: string; home: string; value: number; source: "" | "Zillow" | "Redfin" }
  | { v: 1; id: string; kind: "money_unrule"; created: string; key: string; revert: boolean }
  | { v: 1; id: string; kind: "money_plan"; created: string; base_version: number; state: PlanState }
  | { v: 1; id: string; kind: "money_project_plan"; created: string; plan: string; token: string; status: string; lines: PlanLineEdit[] }
  | { v: 1; id: string; kind: "money_note"; created: string; nkind: NoteKind; bucket: "Personal" | "AWT"; date: string; text: string; amount: number | null; miles: number | null; photos: number }
  | { v: 1; id: string; kind: "money_taxdoc"; created: string; year: number; doc: string; name: string; ext: TaxDocExt }
  | { v: 1; id: string; kind: "money_taxpaid"; created: string; op: "stub"; stub: { who: "wade" | "julie"; as_of: string; fed_ytd: number; ca_ytd: number; fed_period?: number; ca_period?: number } }
  | { v: 1; id: string; kind: "money_taxpaid"; created: string; op: "payment"; payment: { date: string; jurisdiction: "fed" | "ca"; tax_year: number; amount: number } }
  | { v: 1; id: string; kind: "money_taxpaid"; created: string; op: "remove"; entry_id: string };

/** One payment as the phone sends it back: `n` names a line already in the plan; a new one has a label instead. */
export interface PlanLineEdit { n?: number; label?: string; date: string; amount: number; low: number; high: number; state: string; in?: boolean }
export type TaxDocExt = "pdf" | "jpg";
export type BillCadence = "monthly" | "quarterly" | "semiannual" | "yearly";
export type NoteKind = "donation" | "mileage" | "receipt" | "note";

const uuid = () => (globalThis.crypto as Crypto).randomUUID();
const head = (now: Date, id: string) => ({ v: 1 as const, id, created: now.toISOString() });

export const queueAnswer = (qid: string, answer: string, now = new Date(), id = uuid()): Payload =>
  ({ ...head(now, id), kind: "twm_queue", qid, answer: answer.trim() });
export const queueAcceptDefault = (qid: string, now = new Date(), id = uuid()): Payload =>
  ({ ...head(now, id), kind: "twm_queue", qid, accept_default: true });
export const deskAnswers = (set: string, answers: Record<string, { choice: string; note: string }>, now = new Date(), id = uuid()): Payload =>
  ({ ...head(now, id), kind: "twm_desk", set, answers });

export const twmFeedback = (file: string, where: string, item: string, text: string, now = new Date(), id = uuid()): Payload =>
  ({ ...head(now, id), kind: "twm_feedback", file, where, item: item.slice(0, 200), text: text.trim() });

/** Marks one "On your desk" item done: the same Done comment the desktop button files (TWM's COO applies it that night). */
export const deskDone = (title: string, now = new Date(), id = uuid()): Payload =>
  twmFeedback("ops/DELIVERY.md", "On your desk", title, "Done (marked from phone)", now, id);

/** A progress note on one card; `item` is the opaque card id from the snapshot. Bench caps it at 1000 characters. */
export const itemNote = (item: string, text: string, now = new Date(), id = uuid()): Payload =>
  ({ ...head(now, id), kind: "item_note", item, text: text.trim().slice(0, 1000) });

/** Wade's checklist (Bench E1): approve or deny one Needs card, with an optional comment. `card` is the opaque card id
    from the snapshot; `fp` is the version of the card this screen showed, so a card that changed since is refused
    with its new text instead of guessed. Bench applies it through the same code as the desktop buttons. */
export const needAct = (card: string, action: "approve" | "deny" | "answer", note = "", fp = "", now = new Date(), id = uuid()): Payload =>
  ({ ...head(now, id), kind: "need_act", card, action, note: note.trim().slice(0, 1000), fp });

export const lpPick = (lp: string, key: string, picked: boolean, now = new Date(), id = uuid()): Payload =>
  ({ ...head(now, id), kind: "lp_pick", lp, key, picked });
/** Map one unmatched worksheet to one entry (Bench feedback 0e82bbd8). Both are the opaque ids the snapshot showed;
    Bench re-derives what it would offer and refuses any pairing that is not in that list. */
export const hsAttach = (file: string, entry: string, now = new Date(), id = uuid()): Payload =>
  ({ ...head(now, id), kind: "hs_attach", file, entry });
export const lpSubmit = (lp: string, plan_hash: string, now = new Date(), id = uuid()): Payload =>
  ({ ...head(now, id), kind: "lp_submit", lp, plan_hash });

export const moneyRecat = (txn: string, bucket: string, category: string, rule = false, now = new Date(), id = uuid()): Payload =>
  ({ ...head(now, id), kind: "money_recat", txn, bucket, category, ...(rule ? { rule: true as const } : {}) });
export const moneyUndo = (txn: string, now = new Date(), id = uuid()): Payload =>
  ({ ...head(now, id), kind: "money_recat", txn, undo: true });

/** Mark one charge as a bill that repeats, or ("") take the mark off. The desk lists it under Bills. */
export const moneyBill = (txn: string, cadence: BillCadence | "", now = new Date(), id = uuid()): Payload =>
  ({ ...head(now, id), kind: "money_bill", txn, cadence });

/** Remember that a merchant is ordinary, or undo that choice. */
export const moneyOk = (merchant: string, normal = true, now = new Date(), id = uuid()): Payload =>
  ({ ...head(now, id), kind: "money_ok", merchant: merchant.trim().toLowerCase().slice(0, 60), normal });

/** Remove one merchant rule the phone made; with `revert` the charges it re-categorized go back to their automatic category. */
export const moneyUnrule = (key: string, revert = true, now = new Date(), id = uuid()): Payload =>
  ({ ...head(now, id), kind: "money_unrule", key, revert });

/** Link a bank row to one of Bench's open projects, or (undo) say it is not that project's. Bench writes its own money_links. */
export const moneyLink = (txn: string, target: string, undo = false, now = new Date(), id = uuid()): Payload =>
  ({ ...head(now, id), kind: "money_link", txn, target, undo });

/** A new group ("Disneyland trip"): Bench makes it, or finds the same name, and links this row to it. */
export const moneyGroup = (txn: string, label: string, now = new Date(), id = uuid()): Payload =>
  ({ ...head(now, id), kind: "money_link", txn, label: label.trim().replace(/\s+/g, " ").slice(0, 40) });

/** A note on one bank row (Wade 12-08); an empty one clears it. */
export const moneyTxnNote = (txn: string, note: string, now = new Date(), id = uuid()): Payload =>
  ({ ...head(now, id), kind: "money_link", txn, note: note.trim().slice(0, 200) });

/** A home's value read on Zillow or Redfin, typed on the phone; the desk dates it today and every net worth figure follows. */
export const moneyHome = (home: string, value: number, source: "" | "Zillow" | "Redfin" = "", now = new Date(), id = uuid()): Payload =>
  ({ ...head(now, id), kind: "money_home", home, value: Math.round(value), source });

export const moneyGroupRename = (group: string, label: string, now = new Date(), id = uuid()): Payload =>
  ({ ...head(now, id), kind: "money_group", group, label: label.trim().replace(/\s+/g, " ").slice(0, 40) });
export const moneyGroupDelete = (group: string, now = new Date(), id = uuid()): Payload =>
  ({ ...head(now, id), kind: "money_group", group, delete: true });

/** The whole editable Money plan; Bench refuses it when base_version is not the plan version it holds. */
export const moneyPlan = (state: PlanState, base_version: number, now = new Date(), id = uuid()): Payload =>
  ({ ...head(now, id), kind: "money_plan", base_version, state });

/** One project's status and payments; the desk refuses it when `token` is not the plan file it holds now. */
export const moneyProjectPlan = (plan: string, token: string, status: string, lines: PlanLineEdit[], now = new Date(), id = uuid()): Payload =>
  ({ ...head(now, id), kind: "money_project_plan", plan, token, status, lines });

/** A note with up to four photos. Bench files the photos and the note; `photos` is how many were uploaded as inbox/files/<id>-<n>.jpg. */
export const moneyNote = (n: { nkind: NoteKind; bucket: "Personal" | "AWT"; date: string; text: string; amount: number | null; miles: number | null; photos: number },
  now = new Date(), id = uuid()): Payload =>
  ({ ...head(now, id), kind: "money_note", ...n, text: n.text.trim().slice(0, 500), photos: Math.max(0, Math.min(4, n.photos)) });

/** One tax document (a PDF or a photo) for a tax year's Dropbox folder. Bench files it there as <doc>-<year>-<name>.<ext>; `doc` is a key from the file's tax_docs.choices. */
export const moneyTaxDoc = (n: { year: number; doc: string; name: string; ext: TaxDocExt }, now = new Date(), id = uuid()): Payload =>
  ({ ...head(now, id), kind: "money_taxdoc", year: n.year, doc: n.doc, name: n.name.trim().slice(0, 60), ext: n.ext });

export const moneyTaxStub = (stub: { who: "wade" | "julie"; as_of: string; fed_ytd: number; ca_ytd: number; fed_period?: number; ca_period?: number }, now = new Date(), id = uuid()): Payload =>
  ({ ...head(now, id), kind: "money_taxpaid", op: "stub", stub });
export const moneyTaxPayment = (payment: { date: string; jurisdiction: "fed" | "ca"; tax_year: number; amount: number }, now = new Date(), id = uuid()): Payload =>
  ({ ...head(now, id), kind: "money_taxpaid", op: "payment", payment });
export const moneyTaxRemove = (entry_id: string, now = new Date(), id = uuid()): Payload =>
  ({ ...head(now, id), kind: "money_taxpaid", op: "remove", entry_id });

export const taxDocPath = (id: string, ext: TaxDocExt) => `${INBOX_DIR}/files/${id}.${ext}`;

/** The document first, then the request that names it, so Bench never sees a request whose file is still on the way. */
export async function sendTaxDocToInbox(remote: Remote, p: Payload, file: Blob): Promise<string> {
  if (p.kind !== "money_taxdoc") throw new Error("Only a tax document request sends a document.");
  if (!remote.createBlob) throw new Error("This connection cannot upload documents.");
  await remote.createBlob(taxDocPath(p.id, p.ext), file);
  return sendToInbox(remote, p);
}

export const notePhotoPath = (id: string, n: number) => `${INBOX_DIR}/files/${id}-${n}.jpg`;

/** Photos first, then the note that names them, so Bench never sees a note whose photos are still on the way. */
export async function sendNoteToInbox(remote: Remote, p: Payload, photos: Blob[]): Promise<string> {
  if (p.kind !== "money_note" || p.photos !== photos.length) throw new Error("A note sends exactly the photos it names.");
  if (photos.length && !remote.createBlob) throw new Error("This connection cannot upload photos.");
  for (let i = 0; i < photos.length; i++) await remote.createBlob!(notePhotoPath(p.id, i + 1), photos[i]);
  return sendToInbox(remote, p);
}

/** Create-only upload of one payload. Resolves to the file path it wrote. */
export async function sendToInbox(remote: Remote, p: Payload): Promise<string> {
  const path = `${INBOX_DIR}/${p.id}.json`;
  await remote.create(path, JSON.stringify(p));
  return path;
}

/** "Sent, waiting for Bench": remembered per item for a few hours, so a rejected answer can be tried again. */
export const SENT_TTL_MS = 3 * 3600 * 1000;
export type Sent = Record<string, number>;
export const sentKey = (kind: "q" | "d" | "p" | "s" | "h", id: string, qid = "") => `${kind}:${id}${qid ? `:${qid}` : ""}`;
export const isWaiting = (sent: Sent, key: string, now = Date.now()) => now - (sent[key] ?? 0) < SENT_TTL_MS;
export const pruneSent = (sent: Sent, now = Date.now()): Sent =>
  Object.fromEntries(Object.entries(sent).filter(([, t]) => now - t < SENT_TTL_MS));

/** A merchant's stable name, as the desk's merchant_key makes it: order numbers dropped, a payment processor's prefix skipped, the first three words. */
export function merchantKey(desc: string): string {
  let d = (desc || "").toLowerCase();
  if (/amazon|amzn/.test(d)) return "amazon";
  if (d.includes("*")) {
    const i = d.indexOf("*"), head = d.slice(0, i).trim(), tail = d.slice(i + 1);
    d = PROCESSORS.has(head) || head.length <= 3 ? tail : head;
  }
  return (d.match(/[a-z0-9+]+/g) ?? []).filter((w) => !/\d/.test(w)).slice(0, 3).join(" ");
}
const PROCESSORS = new Set(["sq", "tst", "sp", "sp+aff", "paypal", "pp", "py", "ckp", "dd", "dnh", "wpy", "sumup", "clr"]);

/** Keep a newly picked group visible while its inbox answer waits for the desk snapshot. */
export const selectedLinkTarget = (linked: string | undefined, pending: string | null): string => pending ?? linked ?? "";
