/** Which charge a listed row is. The desk's windows (last 30 days, months, deposits) carry a date, an amount and a name, and in a newer
 *  file the row's own id `i`. With the id the charge is known; without it a row is matched only when one charge fits, never guessed. */
import type { Charge, MoneyFile } from "./moneyTypes.ts";
import type { Money } from "./snapshot.ts";
import { merchantKey } from "./inbox.ts";

/** A row as the lists have it: `a` above 0 is money out. `bucket` when the list says whose it is (the rental's books). */
export interface ListedCharge { d: string; a: number; v: string; i?: string; bucket?: string }
export interface ChargeIndex { byId: Map<string, Charge>; byKey: Map<string, string | null>; vendors: Set<string> }

const keyOf = (d: string, a: number, v: string) => `${d}|${a.toFixed(2)}|${merchantKey(v)}`;

/** Every charge this phone knows: the desk's charge list, plus the last 30 days of Activity (transfers, deposits and the rental are only there). */
export function chargeIndex(m: MoneyFile | null | undefined, data: Money | undefined): ChargeIndex {
  const byId = new Map<string, Charge>(), byKey = new Map<string, string | null>();
  const add = (key: string, id: string) => { const had = byKey.get(key); byKey.set(key, had === undefined || had === id ? id : null); };
  for (const c of m?.spend?.charges ?? []) if (c.i) { byId.set(c.i, c); add(keyOf(c.d, c.a, c.v), c.i); }
  for (const r of data?.recent ?? []) {
    if (r.amount == null) continue;
    const known = byId.get(r.id);
    byId.set(r.id, known ? { ...known, b: r.bucket, c: r.category } : { i: r.id, d: r.date, a: -r.amount, v: r.merchant, k: "", b: r.bucket, c: r.category });
    add(keyOf(r.date, -r.amount, r.merchant), r.id);
  }
  return { byId, byKey, vendors: new Set((m?.spend?.charges ?? []).map((c) => c.v)) };
}

/** The charge behind a row; null when it has no id and cannot be told for certain (two alike, a statement adjustment). */
export function findCharge(ix: ChargeIndex, row: ListedCharge): Charge | null {
  if (!row.i) return ix.byId.get(ix.byKey.get(keyOf(row.d, row.a, row.v)) ?? "") ?? null;
  const known = ix.byId.get(row.i);
  if (known) return known;
  return { i: row.i, d: row.d, a: row.a, v: row.v, k: "", b: row.bucket ?? "", c: "" };   // not in this phone's list (last year's, the rental's): the row itself, its category unknown; the desk edits a charge of any age by its id
}
