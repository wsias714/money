// Pure helpers for the spending drill-down pages: everything is worked out from the desk's list of charges
// (spend.charges, newest first). No DOM.
import type { Charge, MoneyFile } from "./moneyTypes.ts";
import { fmtFull, shortDate } from "./moneyFormat.ts";

/** What a row says about money that came back, and how its amount reads: a refunded charge stays in the list. */
export const refundNote = (c: Charge): string => (c.r ? ` · ${fmtFull(c.r)} refunded ${shortDate(c.rd ?? "")}` : c.a < 0 ? " · credit" : "");
export const amountText = (c: Charge): string => (c.a < 0 ? `+${fmtFull(-c.a)}` : fmtFull(c.a));
/** Rows that are purchases: a credit with no charge is not one. */
export const chargeCount = (rows: Charge[]): number => rows.filter((c) => c.a >= 0).length;

const MON3 = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const mon3 = (ym: string) => MON3[Number(ym.slice(5, 7)) - 1] ?? ym;
export const monthName = (ym: string) => `${["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][Number(ym.slice(5, 7)) - 1] ?? ym} ${ym.slice(0, 4)}`;

/** The 12 full months before the month of `through` (oldest first), then that month itself (so far). */
export function monthsThrough(through: string): string[] {
  const m = /^(\d{4})-(\d{2})/.exec(through);
  if (!m) return [];
  let y = Number(m[1]), mo = Number(m[2]);
  const out = [`${y}-${String(mo).padStart(2, "0")}`];
  for (let i = 0; i < 12; i++) {
    mo -= 1;
    if (mo < 1) { mo = 12; y -= 1; }
    out.unshift(`${y}-${String(mo).padStart(2, "0")}`);
  }
  return out;
}

/** The month in progress as the desk counts it: the one after its last full month. The newest bank row can still be last month's on the first days of a month. */
export function deskMonth(m: MoneyFile): string {
  const last = /^(\d{4})-(\d{2})/.exec(m.monthly?.[m.monthly.length - 1]?.month ?? "");
  if (!last) return m.data_through;
  const y = Number(last[1]), mo = Number(last[2]);
  return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, "0")}`;
}

/** Dollars per month, in the order of `months`. */
export function seriesOf(charges: Charge[], months: string[]): number[] {
  const at = new Map(months.map((ym, i) => [ym, i] as const));
  const out = months.map(() => 0);
  for (const c of charges) { const i = at.get(c.d.slice(0, 7)); if (i != null) out[i] += c.a; }
  return out.map((v) => Math.round(v * 100) / 100);
}

export interface VendorRow { name: string; n12: number; n3: number; count: number; last: string }
/** Vendors in these charges, biggest 12-month total first. `months` is the 13-month list (last = month so far, left out of totals). */
export function vendorsOf(charges: Charge[], months: string[]): VendorRow[] {
  const full = new Set(months.slice(0, 12)), last3 = new Set(months.slice(9, 12));
  const by = new Map<string, VendorRow>();
  for (const c of charges) {
    const r = by.get(c.v) ?? { name: c.v, n12: 0, n3: 0, count: 0, last: "" };
    const ym = c.d.slice(0, 7);
    if (full.has(ym)) { r.n12 += c.a; r.count += c.a >= 0 ? 1 : 0; }
    if (last3.has(ym)) r.n3 += c.a / 3;
    if (c.d > r.last) r.last = c.d;
    by.set(c.v, r);
  }
  return [...by.values()].filter((r) => r.count > 0).sort((a, b) => b.n12 - a.n12 || b.count - a.count);
}

export interface MonthGroup { month: string; total: number; rows: Charge[] }
/** Charges grouped by month, newest first (the input is already newest first). */
export function groupByMonth(charges: Charge[]): MonthGroup[] {
  const out: MonthGroup[] = [];
  for (const c of charges) {
    const ym = c.d.slice(0, 7);
    let g = out[out.length - 1];
    if (!g || g.month !== ym) { g = { month: ym, total: 0, rows: [] }; out.push(g); }
    g.total += c.a; g.rows.push(c);
  }
  return out;
}

/** The category a charge counts under in a mix: what an Amazon order was when the desk has read it, else the ledger category. */
export const mixKey = (c: Charge) => c.m || c.c || "Uncategorized";

export interface MixRow { name: string; total: number; share: number; count: number }
/** What the last 12 full months of these charges were, by ledger category (a charge with none is "Uncategorized"), biggest first. Past `max` rows the rest fold into "Other". */
export function mixOf(charges: Charge[], months: string[], max = 8): MixRow[] {
  const full = new Set(months.slice(0, 12));
  const by = new Map<string, MixRow>();
  let all = 0;
  for (const c of charges) {
    if (!full.has(c.d.slice(0, 7))) continue;
    const name = mixKey(c);
    const r = by.get(name) ?? { name, total: 0, share: 0, count: 0 };
    r.total += c.a; r.count += c.a >= 0 ? 1 : 0; all += c.a;
    by.set(name, r);
  }
  const rows = [...by.values()].sort((a, b) => b.total - a.total);
  const keep = rows.length > max ? rows.slice(0, max - 1) : rows;
  if (rows.length > max) {
    const rest = rows.slice(max - 1);
    keep.push({ name: "Other", total: rest.reduce((a, r) => a + r.total, 0), share: 0, count: rest.reduce((a, r) => a + r.count, 0) });
  }
  return keep.map((r) => ({ ...r, share: all > 0 ? r.total / all : 0 }));
}

/** Everything in the Needs total: card charges outside the ten lines (still openable by id), plus the payments with no charge
    (mortgage, nanny, car) and the statement's adjustments. An older data file has no needs rows: fall back to the charges. */
export function needCharges(m: MoneyFile): Charge[] {
  const names = new Set((m.savings_review?.composition?.needs ?? []).map((x) => x.name));
  const rows = (m.savings_review?.composition?.rows ?? []).filter((x) => names.has(x.s));
  if (!rows.some((x) => x.i)) return (m.spend?.charges ?? []).filter((c) => c.k === "needs");
  const byId = new Map((m.spend?.charges ?? []).map((c) => [c.i, c]));
  return rows.map((x) => {
    const c = x.i ? byId.get(x.i) : undefined;
    return c ? { ...c, a: x.a, k: "needs" } : { d: x.d, a: x.a, v: x.v, c: x.c, s: x.s, k: "needs", b: "Personal" };
  });
}

/** One vendor's charges, plus the payments only the savings statement has (mortgage, nanny, its adjustments), so no row on Needs opens onto an empty page. */
export function vendorCharges(m: MoneyFile, name: string): Charge[] {
  const own = (m.spend?.charges ?? []).filter((c) => c.v === name);
  const paid = needCharges(m).filter((c) => c.v === name && !c.i && !own.includes(c));
  return paid.length ? [...own, ...paid].sort((a, b) => b.d.localeCompare(a.d)) : own;
}
