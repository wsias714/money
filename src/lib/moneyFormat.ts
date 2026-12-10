// Small display helpers for the Money Overview and Spending screens. Pure, no DOM.
import type { FlowBreakdown, Layer, MoneyFile } from "./moneyTypes.ts";
import { assume, planYearBase, yearSummary } from "./moneyEngine.ts";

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
export const fmtSigned = (n: number) => (n > 0 ? `+${fmtK(n)}` : fmtK(n));

/** A rate that may arrive as a fraction (0.31) or a percent (31), as a whole percent number. */
export const pctOf = (r: number) => Math.round(Math.abs(r) <= 1.5 ? r * 100 : r);

/** "through Mon, built 07:42" from data_through (YYYY-MM-DD) and built_at (ISO). */
export function headerLine(dataThrough: string, builtAt: string): string {
  const parts = /^(\d{4})-(\d\d)-(\d\d)/.exec(dataThrough);
  const day = parts ? new Date(+parts[1], +parts[2] - 1, +parts[3]).toLocaleDateString("en-US", { weekday: "short" }) : dataThrough;
  const b = new Date(builtAt);
  const time = Number.isNaN(b.getTime()) ? "" : `${String(b.getHours()).padStart(2, "0")}:${String(b.getMinutes()).padStart(2, "0")}`;
  return time ? `through ${day}, built ${time}` : `through ${day}`;
}

/** Saved vs spent split of the plan year's after-tax pay, as whole percents [saved, spent]. Worked out from the two
    amounts: the file's own rate_base is a percent while the engine's is a fraction, and 1.1 (percent) read as a fraction is 110%. */
export function savedSpent(m: MoneyFile): [number, number] {
  const { income: inc, usual } = planYearBase(m);
  const s = inc > 0 ? Math.max(0, Math.min(100, Math.round(((inc - usual) / inc) * 100))) : 0;
  return [s, 100 - s];
}

/** Budget left in the plan year: after-tax income less the savings target, usual spending and plans that are on. */
export function freeToPlan(m: MoneyFile): number {
  return yearSummary(m, m.plan).left;   // one rule for the tile and the Plan screen: plan-year plans only, budgets in force
}

/** Tax-advantaged room not yet planned, summed over accounts (never negative per row). */
export const taxRoomUnused = (m: MoneyFile) => m.tax.room.reduce((s, r) => s + Math.max(0, r.limit - r.planned), 0);

/** Asset classes off their target mix by the drift threshold, plus accounts holding too much cash. */
export function investmentsToCheck(m: MoneyFile): { count: number; items: string[] } {
  const { classes, accounts } = m.allocation;
  const { drift, cash } = assume(m);
  const total = classes.reduce((s, c) => s + c.value, 0);
  const items: string[] = [];
  if (total > 0) for (const c of classes) {
    const target = m.plan.mix_targets[c.name];
    if (target == null) continue;
    const pct = (c.value / total) * 100;
    if (Math.abs(pct - target) >= drift) items.push(`${c.name} ${Math.round(pct)}% vs ${target}% target`);
  }
  for (const a of accounts) if (a.cash_pct >= cash) items.push(`${a.label} ${Math.round(a.cash_pct)}% cash`);
  return { count: items.length, items };
}

export type CashState = "below" | "within" | "above";
export const cashState = (m: MoneyFile): CashState => (m.cash_now < m.floor ? "below" : m.cash_now > m.ceiling ? "above" : "within");

export interface FlowStep { key: keyof FlowBreakdown; label: string; value: number; from: number; kind: "total" | "out" | "kept" }

/** Waterfall steps: gross as the full bar, each outflow stepping down from the running total, then what is left. */
export function waterfallSteps(f: FlowBreakdown): FlowStep[] {
  const outs: [keyof FlowBreakdown, string, FlowStep["kind"]][] = [
    ["taxes", "Taxes", "out"], ["pretax_savings", "401(k) and HSA from pay", "kept"], ["health", "Health premiums from pay", "out"], ["needs", "Needs", "out"], ["discretionary", "Discretionary", "out"],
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
