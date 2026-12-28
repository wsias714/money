/** The figures behind the pay split and the project timeline. The desk's amounts, only added up. No DOM. */
import type { MoneyFile, ProjectPlan } from "./moneyTypes.ts";

export interface PaySplit { months: number; saved: number; spent: number; promised: number; total: number; target: number; byNeeds: boolean }

/** The last three full months, as an average month: what was saved, what was spent by choice, and what was promised before any choice
 *  (taxes and needs). Needs against choices comes from the monthly table's shares; without it, only taxes count as promised. */
export function paySplit(m: MoneyFile, targetPct: number): PaySplit | null {
  const rows = (m.savings_review?.monthly ?? []).slice(-3);
  if (!rows.length) return null;
  const avg = (v: number[]) => v.reduce((s, x) => s + x, 0) / v.length;
  const total = avg(rows.map((r) => r.den)), saved = avg(rows.map((r) => r.saved)), taxes = avg(rows.map((r) => r.taxes));
  if (total <= 0) return null;
  const split = rows.map((r) => m.monthly?.find((x) => x.month === r.month)).filter((x) => x?.needs != null && x.choices != null);
  const needs = split.reduce((s, x) => s + x!.needs!, 0), choices = split.reduce((s, x) => s + x!.choices!, 0);
  const byNeeds = split.length === rows.length && needs + choices > 0;
  const rest = Math.max(0, total - saved - taxes), needShare = byNeeds ? Math.max(0, Math.min(1, needs / (needs + choices))) : 0;
  return { months: rows.length, total, saved, spent: rest * (1 - needShare), promised: taxes + rest * needShare, target: (total * targetPct) / 100, byNeeds };
}

export interface Dot { month: string; paid: number; due: number; late: boolean }
export interface TimelineRow { id: string; name: string; dots: Dot[] }

export const addMonths = (ym: string, n: number) => new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1 + n, 1)).toISOString().slice(0, 7);

/** One row per active project, one dot per month with a payment: how much of it is paid and how much is still to pay. The months run
 *  from the earliest recent payment (at most two back) to the last one ahead (at most nine). */
export function timeline(plans: ProjectPlan[], today: string): { months: string[]; rows: TimelineRow[]; max: number } {
  const now = today.slice(0, 7), first = addMonths(now, -2), last = addMonths(now, 9);
  const rows = plans.filter((p) => p.status === "active").map((p) => {
    const by = new Map<string, Dot>();
    for (const x of p.lines) {
      if (x.in || x.amount <= 0) continue;
      const month = x.date.slice(0, 7);
      // a late payment is still owed: it shows in this month
      const show = x.late && x.remaining > 0 && month < now ? now : month;
      if (show < first || show > last) continue;
      const d = by.get(show) ?? { month: show, paid: 0, due: 0, late: false };
      d.paid += x.paid ?? Math.max(0, x.amount - x.remaining); d.due += Math.max(0, x.remaining); d.late ||= x.late && x.remaining > 0;
      by.set(show, d);
    }
    return { id: p.id, name: p.name, dots: [...by.values()].sort((a, b) => a.month.localeCompare(b.month)) };
  }).filter((r) => r.dots.length);
  const used = rows.flatMap((r) => r.dots.map((d) => d.month)).sort();
  const start = used.length && used[0] < now ? used[0] : now, end = used.length ? used[used.length - 1] : now;
  const months: string[] = [];
  for (let m = start; m <= (end > addMonths(start, 4) ? end : addMonths(start, 4)); m = addMonths(m, 1)) months.push(m);
  return { months, rows: rows.sort((a, b) => (a.dots.find((d) => d.due > 0)?.month ?? "9").localeCompare(b.dots.find((d) => d.due > 0)?.month ?? "9")),
    max: Math.max(1, ...rows.flatMap((r) => r.dots.map((d) => d.paid + d.due))) };
}
