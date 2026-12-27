/* The outbox in this phone's storage, and the sending: in order, again whenever there is signal. */
import { useSyncExternalStore } from "react";
import { describeError, dropboxRemote, isAuthError, isConnected, isScopeError } from "./lib/dropbox.ts";
import { summary } from "./lib/dbxerr.ts";
import { sendToInbox, type Payload } from "./lib/inbox.ts";
import { OUTBOX_KEY } from "./lib/money.ts";
import { settle, TOO_OLD_MS, type OutItem } from "./lib/outbox.ts";

const load = (): OutItem[] => { try { const x = JSON.parse(localStorage.getItem(OUTBOX_KEY) || "[]") as OutItem[]; return Array.isArray(x) ? x.filter((i) => i?.p?.id) : []; } catch { return []; } };
let items: OutItem[] = load();
const subs = new Set<() => void>();
const set = (next: OutItem[]) => {
  if (next === items) return;
  items = next;
  try { localStorage.setItem(OUTBOX_KEY, JSON.stringify(next)); } catch { /* held in memory until the app closes */ }
  subs.forEach((f) => f());
};
const patch = (id: string, change: Partial<OutItem>) => set(items.map((x) => (x.p.id === id ? { ...x, ...change } : x)));

/** "sent" once it is in the inbox (a second try of one that got there counts), "offline" to try again, else what the person has to fix. */
async function upload(p: Payload): Promise<"sent" | "offline" | string> {
  try { await sendToInbox(dropboxRemote(), p); return "sent"; }
  catch (e) {
    if (/conflict/.test(summary(e))) return "sent";
    if (isScopeError(e)) return "This Dropbox login is read-only. Open Settings, sign out, and connect again to allow answers.";
    if (isAuthError(e)) return "Dropbox login expired. Open Settings and reconnect.";
    const status = (e as { status?: number })?.status;
    return !status || status === 429 || status >= 500 ? "offline" : `Not sent: ${describeError(e)}`;
  }
}

let flushing: Promise<void> | null = null;
/** Send everything still only on this phone, oldest first; stop at the first that cannot go. */
export function flush(): Promise<void> {
  flushing ??= (async () => {
    for (;;) {
      const next = items.find((x) => !x.up && !x.failed && !x.done);
      if (!next || !isConnected()) return;
      if (Date.now() - next.at > TOO_OLD_MS) { patch(next.p.id, { failed: "old" }); continue; }
      if (await upload(next.p) !== "sent") return;
      patch(next.p.id, { up: Date.now() });
    }
  })().finally(() => { flushing = null; });
  return flushing;
}

/** The app's one way to send an edit. "" once it is safe: sent, or held here to go when there is signal. */
export async function sendHeld(p: Payload): Promise<string> {
  await flush();
  const behind = items.some((x) => !x.up && !x.failed && !x.done);   // an earlier one is still waiting: keep the order
  const got = behind ? "offline" : await upload(p);
  if (got !== "sent" && got !== "offline") return got;
  set([...items, { p, at: Date.now(), ...(got === "sent" ? { up: Date.now() } : {}) }]);
  return "";
}

export const settleOutbox = (inbox: { applied?: string[]; dropped?: string[] } | undefined) => set(settle(items, inbox));
export const dismiss = (id: string) => set(items.filter((x) => x.p.id !== id));
export const useOutbox = (): OutItem[] => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => items);
