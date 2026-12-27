/* The outbox in this phone's storage, and the sending: in order, again whenever there is signal. */
import { useSyncExternalStore } from "react";
import { heardPlan } from "./usePendingPlans.ts";
import { heardStep } from "./usePendingSteps.ts";
import type { Word } from "./lib/waiting.ts";
import { describeError, dropboxRemote, isAuthError, isConnected, isScopeError } from "./lib/dropbox.ts";
import { summary } from "./lib/dbxerr.ts";
import { sendToInbox, type Payload } from "./lib/inbox.ts";
import { OUTBOX_KEY } from "./lib/money.ts";
import { heardRecat } from "./usePendingRecat.ts";
import { settle, takeOld, TOO_OLD_MS, type OutItem } from "./lib/outbox.ts";

const OLD_KEY = "bm-outbox";
const load = (): OutItem[] => {
  let own: OutItem[] = [];
  try {
    const x = JSON.parse(localStorage.getItem(OUTBOX_KEY) || "[]") as OutItem[];
    if (Array.isArray(x)) own = x.filter((i) => i?.p?.id);
    const { mine, left } = takeOld(localStorage.getItem(OLD_KEY));
    if (!mine.length) return own;
    own = [...own, ...mine.filter((m) => !own.some((o) => o.p.id === m.p.id))];
    localStorage.setItem(OUTBOX_KEY, JSON.stringify(own));   // written under the new name before the old one is touched
    if (left) localStorage.setItem(OLD_KEY, left); else localStorage.removeItem(OLD_KEY);
  } catch { /* storage blocked or full: go on with what was read */ }
  return own;
};
let items: OutItem[] = load();
const subs = new Set<() => void>();
const set = (next: OutItem[]) => {
  if (next === items) return;
  items = next;
  try { localStorage.setItem(OUTBOX_KEY, JSON.stringify(next)); } catch { /* held in memory until the app closes */ }
  subs.forEach((f) => f());
};
const patch = (id: string, change: Partial<OutItem>) => set(items.map((x) => (x.p.id === id ? { ...x, ...change } : x)));

/** What the screens show ahead of the file follows what became of the edit. */
function heard(p: Payload, word: Word) {
  if (p.kind === "money_recat" && !("undo" in p)) heardRecat(p.txn, p.category, word);
  else if (p.kind === "money_step") heardStep(p.year, p.step, p.done, word);
  else if (p.kind === "money_project_plan" && "status" in p) heardPlan(p.plan, p.token, word);
}

/** "sent" once it is in the inbox (a second try of one that got there counts), "wait" to try again later (no signal, or a login to
    fix), else why Dropbox will never take it. */
/** Why nothing can go until the person does something about the Dropbox login; "" when nothing is in the way. */
export let loginProblem = "";
async function upload(p: Payload): Promise<"sent" | "wait" | string> {
  loginProblem = "";
  try { await sendToInbox(dropboxRemote(), p); return "sent"; }
  catch (e) {
    if (/conflict/.test(summary(e))) return "sent";
    if (isScopeError(e)) loginProblem = "This Dropbox login is read-only. Open Settings, sign out, and connect again.";
    else if (isAuthError(e)) loginProblem = "Dropbox login expired. Open Settings and reconnect.";
    if (loginProblem) return "wait";
    const status = (e as { status?: number })?.status;
    return !status || status === 429 || status >= 500 ? "wait" : `Not sent: ${describeError(e)}`;
  }
}

const unsent = (x: OutItem) => !x.up && !x.failed && !x.done;
const refused = new Map<string, string>();
let flushing: Promise<void> | null = null;
/** Send everything still only on this phone, oldest first; stop at the first that has to wait. */
export function flush(): Promise<void> {
  flushing ??= (async () => {
    for (;;) {
      const next = items.find(unsent);
      if (!next || !isConnected()) return;
      if (Date.now() - next.at > TOO_OLD_MS) { patch(next.p.id, { failed: "old" }); heard(next.p, "no"); continue; }
      const got = await upload(next.p);
      if (got === "wait") { if (loginProblem) set([...items]); return; }   // the banner reads it
      if (got === "sent") { patch(next.p.id, { up: Date.now() }); heard(next.p, "up"); }
      else { refused.set(next.p.id, got); patch(next.p.id, { failed: "refused" }); heard(next.p, "no"); }
    }
  })().finally(() => { flushing = null; });
  return flushing;
}

/** The app's one way to send an edit: held on the phone first, so closing the app cannot lose it. "" once it is safe. */
export async function sendHeld(p: Payload): Promise<string> {
  set([...items, { p, at: Date.now() }]);
  await flush();
  if (items.some((x) => x.p.id === p.id && unsent(x))) await flush();   // added as the last pass was ending
  const why = refused.get(p.id);
  if (why) set(items.filter((x) => x.p.id !== p.id));   // the screen says why; nothing to hold
  return why ?? "";
}

let looks = 0;   // the first look is at the copy saved on this phone
export const settleOutbox = (inbox: { applied?: string[]; dropped?: string[] } | undefined) => {
  const next = settle(items, inbox, Date.now(), looks++ > 0);
  for (const x of next) {
    const was = items.find((o) => o.p.id === x.p.id);
    if (x.done && !was?.done) heard(x.p, "ok"); else if (x.failed && !was?.failed) heard(x.p, "no");
  }
  set(next);
};
export const dismiss = (id: string) => set(items.filter((x) => x.p.id !== id));
/** How many edits exist only on this phone (Forget this device erases them, so it asks first). */
export const unsentCount = () => items.filter(unsent).length;
export const useOutbox = (): OutItem[] => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => items);
