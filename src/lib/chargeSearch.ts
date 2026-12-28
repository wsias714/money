/** Search and filters for Activity > All charges. Money out is negative, money in positive. Transfers are listed only under their own
 *  choice, "xfer". */
import { isTransfer } from "./transfers.ts";
export type Flow = "all" | "out" | "in" | "xfer";
export interface ChargeFilter { q: string; flow: Flow; min: string; max: string; bucket: string; category: string }
export const NO_FILTER: ChargeFilter = { q: "", flow: "all", min: "", max: "", bucket: "", category: "" };

type Row = { merchant: string; category: string; bucket: string; amount: number | null; extra?: string };   // extra: store name, project, note, month

/** "$1,250.40" or "1250" as a number; null when the text is not an amount. */
export const asAmount = (text: string): number | null => {
  const t = text.replace(/[$,\s]/g, "");
  return /^-?(\d+(\.\d*)?|\.\d+)$/.test(t) ? Math.abs(Number(t)) : null;
};

export const isFiltered = (f: ChargeFilter): boolean =>
  !!f.q.trim() || f.flow !== "all" || asAmount(f.min) != null || asAmount(f.max) != null || !!f.bucket || !!f.category;

/** A typed number matches the amount too: "45" finds 45.00 to 45.99, "45.20" only 45.20. Min and max ignore the direction. */
export function filterCharges<T extends Row>(rows: T[], f: ChargeFilter): T[] {
  const needle = f.q.trim().toLowerCase(), typed = asAmount(needle), cents = needle.includes(".");
  const min = asAmount(f.min), max = asAmount(f.max);
  return rows.filter((r) => {
    const size = r.amount == null ? null : Math.abs(r.amount);
    if (needle && !`${r.merchant} ${r.category} ${r.bucket} ${r.extra ?? ""}`.toLowerCase().includes(needle)
      && !(typed != null && size != null && (cents ? Math.abs(size - typed) < 0.005 : Math.floor(size) === typed))) return false;
    if (isTransfer(r.category) !== (f.flow === "xfer")) return false;
    if ((f.flow === "out" || f.flow === "in") && (r.amount == null || (f.flow === "out" ? r.amount >= 0 : r.amount <= 0))) return false;
    if (min != null && (size == null || size < min)) return false;
    if (max != null && (size == null || size > max)) return false;
    return (!f.bucket || r.bucket === f.bucket) && (!f.category || r.category === f.category);
  });
}

export const totals = (rows: Row[]): { out: number; in: number } => rows.reduce((t, r) => {
  const a = r.amount ?? 0;
  return a < 0 ? { ...t, out: t.out - a } : { ...t, in: t.in + a };
}, { out: 0, in: 0 });
