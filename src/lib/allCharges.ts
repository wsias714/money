/** Every charge this phone holds, for the one search: the last 30 days (with deposits and the rental), the desk's charge list, and the
 *  older rows of last year's months. Money out is negative, as in Activity. No DOM, so node can test it. */
import type { MoneyFile } from "./moneyTypes.ts";
import type { Money } from "./snapshot.ts";
import { shopLabel } from "./shopName.ts";
import { monthName } from "./moneyCharges.ts";

export interface AnyCharge { id: string; date: string; merchant: string; amount: number | null; bucket: string; category: string; extra: string }

export function everyCharge(m: MoneyFile | null | undefined, data: Money | undefined): AnyCharge[] {
  const lk = data?.links, seen = new Set<string>(), out: AnyCharge[] = [];
  const words = (id: string, merchant: string, date: string) =>
    [shopLabel(merchant), lk?.targets.find((t) => t.key === lk.linked?.[id])?.label, lk?.notes?.[id], monthName(date)].filter(Boolean).join(" ");
  const add = (id: string, date: string, merchant: string, amount: number | null, bucket: string, category: string, line = "") => {
    const key = id || `${date}|${amount}|${merchant}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ id, date, merchant, amount, bucket, category, extra: `${words(id, merchant, date)} ${line}` });
  };
  for (const r of data?.recent ?? []) add(r.id, r.date, r.merchant, r.amount, r.bucket, r.category);
  const listed = m?.spend?.charges ?? [];
  for (const c of listed) add(c.i ?? "", c.d, c.v, -c.a, c.b ?? "Personal", c.c ?? "");
  const oldest = listed.reduce((d, c) => (c.d < d ? c.d : d), "9999");   // from here on the list is the record; the months only fill in before it
  const months = m?.savings_review?.composition?.months;
  for (const w of [...(months?.prior ?? []), ...(months?.current ?? [])]) for (const row of w.rows) for (const c of row.rows) {
    if (c.d < oldest && c.v !== "Monthly share and adjustments") add(c.i ?? "", c.d, c.v, -c.a, "Personal", "", row.name);   // these months say which spending line, not the category: searchable, not shown as one
  }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}
