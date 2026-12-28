/* Every edit the phone sends is held here: shown on screen at once, uploaded as soon as there is signal, and kept until the desk says
   it took it (snapshot inbox.applied) or refused it (inbox.dropped). Pure: no storage, no Dropbox; outboxStore.ts does those. */
import type { Payload } from "./inbox.ts";
import type { Money } from "./snapshot.ts";
import { localDay } from "./moneyFormat.ts";
import { NO_WORD_MS } from "./waiting.ts";

export interface OutItem { p: Payload; at: number; up?: number; done?: number; failed?: "refused" | "old" | "silent" }
export type OutState = "here" | "sent" | "done" | "failed";

export const TOO_OLD_MS = 3 * 86_400_000;   // the desk refuses a decision made on a three-day-old screen
const KEEP_MS = 86_400_000, MAX_ITEMS = 100;

export const outState = (x: OutItem): OutState => (x.failed ? "failed" : x.done ? "done" : x.up ? "sent" : "here");

/** Mark what the desk has answered; let go of what it took a day ago. One uploaded days ago with no word either way stays,
    marked: the desk slept through it, or answered too long ago to say. `fresh` is false for the copy saved on this phone, too old to judge silence by. */
export function settle(items: OutItem[], inbox: { applied?: string[]; dropped?: string[] } | undefined, now = Date.now(), fresh = true): OutItem[] {
  const applied = new Set(inbox?.applied ?? []), dropped = new Set(inbox?.dropped ?? []);
  let changed = false;
  const out = items.map((x) => {
    if (x.done || (x.failed && x.failed !== "silent")) return x;
    if (applied.has(x.p.id)) { changed = true; const { failed: _was, ...rest } = x; return { ...rest, done: now }; }
    if (dropped.has(x.p.id)) { changed = true; return { ...x, failed: "refused" as const }; }
    if (fresh && !x.failed && x.up && now - x.up > NO_WORD_MS) { changed = true; return { ...x, failed: "silent" as const }; }
    return x;
  }).filter((x) => !x.done || now - x.done < KEEP_MS).slice(-MAX_ITEMS);
  return changed || out.length !== items.length ? out : items;
}

/** Edits an earlier version of this app left under the old queue name, which the Bench app also uses: ours move here,
    anything else stays. `left` is what to keep under the old name, "" for nothing. */
export function takeOld(oldText: string | null): { mine: OutItem[]; left: string } {
  let all: OutItem[] = [];
  try { const x = JSON.parse(oldText || "[]"); if (Array.isArray(x)) all = x; } catch { /* unreadable: nothing to take */ }
  const isMine = (i: OutItem) => !!i?.p?.id && i.p.kind.startsWith("money_");
  const rest = all.filter((i) => !isMine(i));
  return { mine: all.filter(isMine), left: rest.length ? JSON.stringify(rest) : "" };
}

export interface Row { date: string; merchant: string; amount: number | null }

/** The snapshot as it will be once the desk has the edits still on their way, so every screen shows them now. Category changes are
    shown by recatPending.ts. */
export function overlay(data: Money, items: OutItem[], find: (txn: string) => Row | undefined): Money {
  const waiting = items.filter((x) => !x.done && !x.failed);
  if (!waiting.length) return data;
  const lk = data.links ?? { targets: [], suggested: {}, linked: {}, spent: [], notes: {} };
  let targets = [...lk.targets], spent = lk.spent.map((s) => ({ ...s, rows: [...(s.rows ?? [])] }));
  const linked = { ...lk.linked }, notes = { ...(lk.notes ?? {}) }, bills = { ...(data.bill_flags ?? {}) };
  let normal = data.normal_merchants ?? [], owed = data.owed;
  /** Move a charge in or out of a project's total (money out is positive, as in the desk's project rows). */
  const count = (key: string, txn: string, dir: 1 | -1) => {
    const row = find(txn), cost = (row?.amount ?? 0) * dir;
    let s = spent.find((t) => t.key === key);
    if (!s) { s = { key, label: targets.find((t) => t.key === key)?.label ?? key, amount: 0, n: 0, rows: [] }; spent.push(s); }
    s.n = Math.max(0, s.n + dir);
    s.amount = Math.round(((s.amount ?? 0) + cost) * 100) / 100;
    if (row) s.rows = dir === 1 ? [row, ...s.rows!].sort((a, b) => b.date.localeCompare(a.date)) : s.rows!.filter((r) => !(r.date === row.date && r.amount === row.amount && r.merchant === row.merchant));
  };
  const put = (txn: string, key: string) => {
    if (linked[txn] === key) return;
    if (linked[txn]) count(linked[txn], txn, -1);
    linked[txn] = key;
    count(key, txn, 1);
  };
  for (const { p } of waiting) {
    if (p.kind === "money_link") {
      if ("note" in p) { if (p.note) notes[p.txn] = p.note; else delete notes[p.txn]; }
      else if ("label" in p) {
        let t = targets.find((x) => x.label.toLowerCase() === p.label.toLowerCase());
        if (!t) { t = { key: `new:${p.label.toLowerCase()}`, label: p.label, own: true }; targets = [...targets, t]; }
        put(p.txn, t.key);
      } else if (p.undo) { if (linked[p.txn] === p.target) { count(p.target, p.txn, -1); delete linked[p.txn]; } }
      else put(p.txn, p.target);
    } else if (p.kind === "money_group") {
      if ("delete" in p) {
        targets = targets.filter((t) => t.key !== p.group);
        spent = spent.filter((s) => s.key !== p.group);
        for (const [txn, key] of Object.entries(linked)) if (key === p.group) delete linked[txn];
      } else targets = targets.map((t) => (t.key === p.group ? { ...t, label: p.label } : t));
    } else if (p.kind === "money_bill") { if (p.cadence) bills[p.txn] = p.cadence; else delete bills[p.txn]; }
    else if (p.kind === "money_owed") {
      const old = owed?.find((o) => o.id === p.txn), row = find(p.txn), rest = (owed ?? []).filter((o) => o.id !== p.txn);
      if (p.what === "received") owed = old ? [...rest, { ...old, got: localDay(new Date(p.created)), from: "" }] : owed;
      else if (!p.what) owed = rest;
      else owed = [...rest, { id: p.txn, what: p.what, amount: p.amount!, by: p.by!, date: row?.date ?? old?.date ?? "", merchant: row?.merchant ?? old?.merchant ?? "", got: "", from: "" }];
    } else if (p.kind === "money_ok") normal = p.normal ? [...new Set([...normal, p.merchant])] : normal.filter((m) => m !== p.merchant);
  }
  return { ...data, links: { ...lk, targets, spent, linked, notes }, bill_flags: bills, normal_merchants: normal, owed };
}

/** An edit in words. `name` is the store of the charge it is about. */
export function describe(p: Payload, name: (txn: string) => string, project: (key: string) => string): string {
  const who = "txn" in p && p.txn ? name(p.txn) : "";
  switch (p.kind) {
    case "money_recat": return "undo" in p ? `Undid the category of ${who}` : `${who} is ${p.category}`;
    case "money_link": return "note" in p ? `Note on ${who}` : "label" in p ? `${who} is in ${p.label}` : p.undo ? `${who} is not in ${project(p.target)}` : `${who} is in ${project(p.target)}`;
    case "money_bill": return p.cadence ? `${who} is a ${p.cadence} bill` : `${who} is not a bill`;
    case "money_bill_stop": return p.stopped ? `${p.name} is cancelled` : `${p.name} is still on`;
    case "money_plan_paid": return !p.label ? "A charge is not a planned payment" : p.txn ? `${p.label}: the charge that paid it` : p.done ? `${p.label} is done` : `${p.label} is not done`;
    case "money_owed": return !p.what ? `Stopped waiting for money on ${who}` : p.what === "received" ? `${who}: the money arrived` : `${who}: waiting for ${p.what === "insurance" ? "insurance money" : `a ${p.what}`}`;
    case "money_ok": return `${p.merchant} is ${p.normal ? "ordinary" : "flagged again"}`;
    case "money_group": return "delete" in p ? `Deleted the project ${project(p.group)}` : `Renamed a project to ${p.label}`;
    case "money_project_plan": return `Changed the plan for ${p.plan}`;
    case "money_step": return p.done ? "Ticked a tax to-do" : "Unticked a tax to-do";
    case "money_taxpaid": return p.op === "stub" ? "Added a pay stub" : p.op === "payment" ? "Added a tax payment" : "Removed a tax entry";
    case "money_home": return "A home value";
    case "money_unrule": return "Removed a category rule";
    default: return "A change";
  }
}
