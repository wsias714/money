/* What the category chips on a charge offer. A charge can have a category the list does not hold, so nothing is ever chosen for the
   person: the likely ones are offered, and only a tap sends. No DOM, so node can test it. */
import { merchantKey } from "./inbox.ts";

export interface Past { merchant: string; category: string }

/** Up to `n` categories worth a chip: what this store's other charges had, most often first, then what is used most overall. The one
 *  the charge has now is left out (it has its own chip), as is anything the list does not offer. */
export function likely(offered: string[], now: string, merchant: string, past: Past[], n = 3): string[] {
  const key = merchantKey(merchant), ok = new Set(offered.filter((c) => c !== now));
  const tally = (rows: Past[]) => {
    const by = new Map<string, number>();
    for (const p of rows) if (ok.has(p.category)) by.set(p.category, (by.get(p.category) ?? 0) + 1);
    return [...by].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([c]) => c);
  };
  const here = key ? tally(past.filter((p) => merchantKey(p.merchant) === key)) : [];
  return [...new Set([...here, ...tally(past)])].slice(0, n);
}

/** Project keys, the one with the latest charge first; those with no charge keep the desk's order, after. */
export function byLatest(keys: string[], spent: { key: string; rows?: { date: string }[] }[]): string[] {
  const last = new Map(spent.map((s) => [s.key, (s.rows ?? []).reduce((d, r) => (r.date > d ? r.date : d), "")]));
  return [...keys].sort((a, b) => (last.get(b) ?? "").localeCompare(last.get(a) ?? ""));
}
