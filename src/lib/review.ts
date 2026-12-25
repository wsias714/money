/* Review items for the Activity tab: the desk's "what changed" rows (new merchant, large charge, ...) that are still waiting for a look.
   "Looks fine" is remembered on this device only; it writes nothing to the desk. */
import type { Money } from "./snapshot.ts";
import { merchantKey } from "./inbox.ts";

export type Today = NonNullable<Money["today"]>[number];
const KEY = "bm-money-normal-merchants";
const KEEP = 200;

export const reviewKey = (t: Today) => merchantKey(t.merchant);

/** A key per card, for the list on screen: one merchant can be flagged twice, and one charge for two reasons. Dismissing still goes by merchant (reviewKey). */
export function reviewCardKeys(items: Today[]): string[] {
  const seen = new Map<string, number>();
  return items.map((t) => {
    const key = [t.id || reviewKey(t), t.kind, t.date, t.amount].join("|"), n = seen.get(key) ?? 0;
    seen.set(key, n + 1);
    return n ? `${key}|${n}` : key;
  });
}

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

/** What still needs a look: the desk's items minus merchants marked ordinary on this phone or the desk. */
export const reviewItems = (data: Money | undefined, normal: string[]): Today[] => {
  const known = new Set([...normal, ...(data?.normal_merchants ?? [])]);
  return (data?.today ?? []).filter((t) => !known.has(reviewKey(t)));
};

const usd = (n: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(Math.abs(n));

/** The category to show on a card ("Clothing"). A rental row's category is the property, so its type leads. */
export const reviewCategory = (t: Today): string =>
  t.bucket === "AWT" ? [...new Set([t.sub_category, t.category].filter(Boolean))].join(" · ") : t.category || t.sub_category || "";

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
