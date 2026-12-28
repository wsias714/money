/* Review items for the Activity tab: the desk's "what changed" rows (new merchant, large charge, ...) that are still waiting for a look.
   "Looks fine" on a new or large charge is about the merchant: this phone remembers it and tells the desk. On a warning (a possible
   duplicate, a price rise, a fee) it is about that one item, remembered here only: a merchant marked fine still warns the next time. */
import { isTransfer } from "./transfers.ts";
import type { Money } from "./snapshot.ts";
import { merchantKey } from "./inbox.ts";

export type Today = NonNullable<Money["today"]>[number];
const KEY = "bm-money-normal-merchants", ITEMS_KEY = "bm-money-reviewed-items";
const KEEP = 200;
/** The kinds a merchant marked fine never silences. */
const WARNINGS = new Set(["duplicate", "price_up", "fee"]);
export const isWarning = (t: Today) => WARNINGS.has(t.kind);

export const reviewKey = (t: Today) => merchantKey(t.merchant);
/** One charge, however many flags it has. */
const chargeKey = (t: Today) => t.id || [reviewKey(t), t.date, t.amount, t.bucket].join("|");
/** One flag on one charge. */
export const itemKey = (t: Today) => `${t.kind}|${chargeKey(t)}`;
/** The desk takes a merchant name of 3 letters or more; a shorter one can only be cleared charge by charge. */
const byMerchant = (t: Today) => !isWarning(t) && reviewKey(t).length >= 3;

const loadList = (key: string): string[] => {
  try {
    const v = JSON.parse(window.localStorage.getItem(key) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch { return []; }
};
const saveList = (key: string, keys: string[]): string[] => {
  const next = keys.slice(-KEEP);
  try { window.localStorage.setItem(key, JSON.stringify(next)); } catch { /* storage full or blocked: the dismissal lasts this visit */ }
  return next;
};
/** What this phone has cleared: merchants, and single items. */
export interface Cleared { merchants: string[]; items: string[] }
export const loadCleared = (): Cleared => ({ merchants: loadList(KEY), items: loadList(ITEMS_KEY) });
export const saveCleared = (c: Cleared): Cleared => ({ merchants: saveList(KEY, c.merchants), items: saveList(ITEMS_KEY, c.items) });
export const addCleared = (c: Cleared, more: Cleared): Cleared => ({ merchants: [...new Set([...c.merchants, ...more.merchants])], items: [...new Set([...c.items, ...more.items])] });
export const dropCleared = (c: Cleared, less: Cleared): Cleared => ({ merchants: c.merchants.filter((k) => !less.merchants.includes(k)), items: c.items.filter((k) => !less.items.includes(k)) });

/** What still needs a look: a warning until it is cleared itself, anything else until its merchant is (on this phone or the desk). */
export function reviewItems(data: Money | undefined, cleared: Cleared): Today[] {
  const known = new Set([...cleared.merchants, ...(data?.normal_merchants ?? [])].filter(Boolean)), items = new Set(cleared.items);
  return (data?.today ?? []).filter((t) => !isTransfer(t.category) && !items.has(itemKey(t)) && (isWarning(t) || !known.has(reviewKey(t))));
}

export interface ReviewCard { key: string; items: Today[]; warning: boolean }
/** One card per charge with all its flags, the charges with a warning first; otherwise the desk's order. */
export function reviewCards(items: Today[]): ReviewCard[] {
  const by = new Map<string, Today[]>();
  for (const t of items) by.set(chargeKey(t), [...(by.get(chargeKey(t)) ?? []), t]);
  const cards = [...by].map(([key, list]) => ({ key, items: [...list].sort((a, b) => Number(isWarning(b)) - Number(isWarning(a))), warning: list.some(isWarning) }));
  return cards.sort((a, b) => Number(b.warning) - Number(a.warning));
}

/** What "Looks fine" on these items remembers: the merchant for a new or large charge, only the item itself for a warning. */
export const clearing = (items: Today[]): Cleared => ({
  merchants: [...new Set(items.filter(byMerchant).map(reviewKey))],
  items: [...new Set(items.filter((t) => !byMerchant(t)).map(itemKey))],
});

/** The items a charge settles once it is recategorized, linked, noted or marked a bill: its flags and its merchant's new or large ones. A warning
    stays until its own question is answered. */
export const settledBy = (items: Today[], id: string, merchant: string): Today[] =>
  items.filter((t) => !isWarning(t) && ((!!id && t.id === id) || (byMerchant(t) && reviewKey(t) === merchantKey(merchant))));

const usd = (n: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(Math.abs(n));

/** The category to show on a card ("Clothing"). A rental row's category is the property, so its type leads. */
export const reviewCategory = (t: Today): string =>
  t.bucket === "AWT" ? [...new Set([t.sub_category, t.category].filter(Boolean))].join(" · ") : t.category || t.sub_category || "";

/** Why the charge is in the list, when the labels do not already say it. */
export function reviewWhy(items: Today[]): string {
  const t = items.find((x) => x.usual != null && x.usual > 0 && x.amount != null);
  const parts: string[] = [];
  if (t) {
    const x = Math.abs(t.amount!) / t.usual!;
    parts.push(x >= 1.5 ? `${x.toFixed(1)}x its usual ${usd(t.usual!)}` : `usually ${usd(t.usual!)}`);
  }
  if (items.some((x) => x.kind === "duplicate")) parts.push("same amount twice within 3 days");
  const looks = items.find((x) => x.looks)?.looks;
  if (looks) parts.push(`looks like ${looks}`);
  return parts.join(", ");
}
