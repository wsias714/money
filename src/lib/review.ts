/* Review items for the Activity tab: the desk's "what changed" rows (new merchant, large charge, ...) that are still waiting for a look.
   "Looks fine" is remembered on this device only; it writes nothing to the desk. */
import type { Money } from "./snapshot.ts";

export type Today = NonNullable<Money["today"]>[number];
const KEY = "bm-money-looks-fine";
const KEEP = 200;   // the most recent dismissals kept on the device

export const reviewKey = (t: Today) => `${t.date}|${t.merchant}|${t.amount}`;

export function loadDismissed(): string[] {
  try {
    const v = JSON.parse(window.localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch { return []; }
}

export function saveDismissed(keys: string[]): string[] {
  const next = keys.slice(-KEEP);
  try { window.localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* storage full or blocked: the dismissal lasts this visit */ }
  return next;
}

/** What still needs a look: the desk's items minus the ones marked "Looks fine" here. */
export const reviewItems = (data: Money | undefined, dismissed: string[]): Today[] =>
  (data?.today ?? []).filter((t) => !dismissed.includes(reviewKey(t)));

const usd = (n: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(Math.abs(n));

/** One plain sentence on why the item is in the list. */
export function reviewWhy(t: Today): string {
  const parts: string[] = [];
  if (t.first_seen && t.first_seen === t.date) parts.push("First time seen.");
  if (t.usual != null && t.amount != null && t.usual > 0) {
    const x = Math.abs(t.amount) / t.usual;
    parts.push(x >= 1.5 ? `${x.toFixed(1)}x its usual ${usd(t.usual)}.` : `Usually ${usd(t.usual)}.`);
  }
  parts.push(`In ${t.bucket}.`);
  return parts.join(" ");
}
