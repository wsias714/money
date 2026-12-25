// Small display helpers for the Money Overview and Spending screens. Pure, no DOM.
import type { FlowBreakdown, Layer, MoneyFile } from "./moneyTypes.ts";

/** $12.3k style: under $1k whole dollars, under $100k one decimal, then whole k, then M. */
export function fmtK(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "–";
  const sign = n < 0 ? "-" : "";
  const a = Math.abs(n);
  if (a < 1000) return `${sign}$${Math.round(a)}`;
  if (a < 100_000) return `${sign}$${trim((a / 1000).toFixed(1))}k`;
  if (a < 999_500) return `${sign}$${Math.round(a / 1000)}k`;
  return `${sign}$${trim((a / 1_000_000).toFixed(1))}M`;
}
const trim = (s: string) => s.replace(/\.0$/, "");

/** Signed version for changes: "+$1.2k" / "-$300". */
/** Whole dollars with thousands separators. */
export const fmtFull = (n: number) => `${n < 0 ? '−' : ''}$${Math.round(Math.abs(n)).toLocaleString('en-US')}`;
/** "Feb 2027" from "2027-02": the short "Feb 27" reads as a day. */
export function monthYear(ym: string): string {
  const m = /^(\d{4})-(\d{2})/.exec(ym ?? "");
  return m ? `${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][+m[2] - 1] ?? m[2]} ${m[1]}` : ym ?? "";
}
export const fmtSigned = (n: number) => (n > 0 ? `+${fmtK(n)}` : fmtK(n));

/** "through Mon, built 07:42" from data_through (YYYY-MM-DD) and built_at (ISO). */
export function headerLine(dataThrough: string, builtAt: string): string {
  const parts = /^(\d{4})-(\d\d)-(\d\d)/.exec(dataThrough);
  const day = parts ? new Date(+parts[1], +parts[2] - 1, +parts[3]).toLocaleDateString("en-US", { weekday: "short" }) : dataThrough;
  const b = new Date(builtAt);
  const time = Number.isNaN(b.getTime()) ? "" : `${String(b.getHours()).padStart(2, "0")}:${String(b.getMinutes()).padStart(2, "0")}`;
  return time ? `through ${day}, built ${time}` : `through ${day}`;
}

export type CashState = "below" | "within" | "above";
export const cashState = (m: MoneyFile): CashState => (m.cash_now < m.floor ? "below" : m.cash_now > m.ceiling ? "above" : "within");

export interface FlowStep { key: keyof FlowBreakdown; label: string; value: number; from: number; kind: "total" | "out" | "kept" }

/** Waterfall steps: gross as the full bar, each outflow stepping down from the running total, then what is left. */
export function waterfallSteps(f: FlowBreakdown): FlowStep[] {
  const outs: [keyof FlowBreakdown, string, FlowStep["kind"]][] = [
    ["taxes", "Taxes", "out"], ["pretax_savings", "401(k) and HSA from pay", "kept"], ["health", "Health premiums from pay", "out"], ["needs", "Needs", "out"], ["discretionary", "Choices", "out"],
  ];
  let at = f.gross;
  const steps: FlowStep[] = [{ key: "gross", label: "Gross income", value: f.gross, from: 0, kind: "total" }];
  for (const [key, label, kind] of outs) {
    const v = f[key];
    if (v == null) continue;   // a figure the dashboard does not have yet (401(k) and HSA from pay): leave the step out, never show 0
    at -= v; steps.push({ key, label, value: v, from: Math.max(0, at), kind });
  }
  if (f.principal) { at -= f.principal; steps.push({ key: "principal", label: "Mortgage principal (neutral)", value: f.principal, from: Math.max(0, at), kind: "out" }); }
  steps.push({ key: "left", label: "Left to save", value: f.left, from: 0, kind: "kept" });
  return steps;
}

/** Cents of each dollar saved. With the desk's headline (`rate`, 12-09) it is saved of total compensation before tax, the employer's deposits in and the mortgage principal neutral; an older file falls back to saved of gross. */
export const centsSaved = (f: FlowBreakdown) => (f.rate != null ? Math.round(f.rate * 100) : f.gross > 0 ? Math.round((((f.pretax_savings ?? 0) + f.left) / f.gross) * 100) : 0);

export const LAYER_LABEL: Record<Layer, string> = { need: "Need", up: "Upgrade", rich: "Enriching", fun: "Fun" };

/** 30 days against usual: "above" at `band` percent over (default 20), "below" at `band` percent under. */
export function vsUsual(n30: number, usual30: number, band = 20): { state: "above" | "below" | "usual"; pct: number } {
  if (usual30 <= 0) return { state: n30 > 0 ? "above" : "usual", pct: 0 };
  const r = n30 / usual30, b = band / 100;
  return r >= 1 + b ? { state: "above", pct: Math.round((r - 1) * 100) } : r <= 1 - b ? { state: "below", pct: Math.round((1 - r) * 100) } : { state: "usual", pct: 0 };
}

/** Short "Dec 9" from YYYY-MM-DD. */
export function shortDate(d: string): string {
  const p = /^(\d{4})-(\d\d)-(\d\d)/.exec(d);
  return p ? new Date(+p[1], +p[2] - 1, +p[3]).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : d;
}

/** This device's calendar day as YYYY-MM-DD (toISOString is UTC: from late afternoon in California it is already tomorrow). */
export const localDay = (d = new Date()): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Round values for a money axis that cover lo to hi in about `n` steps: 0, 50k, 100k. */
export function niceTicks(lo: number, hi: number, n = 3): number[] {
  const span = hi - lo;
  if (!(span > 0)) return [lo, lo + 1];
  const raw = span / n, pow = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map((k) => k * pow).find((v) => v >= raw - 1e-9) ?? 10 * pow;
  const from = Math.floor(lo / step + 1e-9), to = Math.ceil(hi / step - 1e-9);
  return Array.from({ length: to - from + 1 }, (_, i) => (from + i) * step);
}
/** An axis label with just enough decimals to tell one step from the next: $7.05M beside $7.10M. */
export function axisMoney(v: number, step: number): string {
  const a = Math.abs(v), unit = Math.max(a, step) >= 1e6 ? 1e6 : Math.max(a, step) >= 1000 ? 1000 : 1;
  if (a === 0) return "$0";
  const s = step / unit, fine = (k: number) => Math.abs(s * 10 ** k - Math.round(s * 10 ** k)) < 1e-6;
  return `${v < 0 ? "-" : ""}$${(a / unit).toFixed(fine(0) ? 0 : fine(1) ? 1 : 2)}${unit === 1e6 ? "M" : unit === 1000 ? "k" : ""}`;
}
