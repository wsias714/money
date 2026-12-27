// Pure helpers for the Net worth view: the forecast's year-ends and what the plans take off it.
import type { MoneyFile, PlanState } from "./moneyTypes.ts";
import { monthLabel, simulate } from "./moneyEngine.ts";

/** Indexes of the Decembers in a list of months. The forecast starts the month after the current one, so only a file built in December has them at 11, 23, ... */
export const yearEnds = (months: string[]): number[] => months.flatMap((mo, i) => (mo.endsWith("-12") ? [i] : []));
/** The December closest to `years` years ahead, or null when the forecast does not reach that far. */
export function yearEndNear(months: string[], years: number): number | null {
  const want = years * 12 - 1;
  if (want >= months.length) return null;
  return yearEnds(months).reduce<number | null>((best, i) => (best == null || Math.abs(i - want) < Math.abs(best - want) ? i : best), null);
}
/** "Dec 2031"; a month that is not a December is named as it is. */
export const yearEndLabel = (ym: string | undefined): string => (!ym ? "" : ym.endsWith("-12") ? `Dec ${ym.slice(0, 4)}` : monthLabel(ym));

/** Dollars the plans and budget changes take out of cash by each forecast month (the same arithmetic the Outlook uses), carried
    forward after the 24 months the plans cover: money spent does not come back. Zero everywhere when there are no plans. */
export function planDelta(m: MoneyFile, plan: PlanState, months: string[]): number[] {
  const rows = simulate(m, plan);
  const base = new Map((m.forecast?.months ?? []).map((r) => [r.month, r.net_worth] as const));
  const cum = new Map(rows.map((r) => [r.month, (base.get(r.month) ?? r.net_worth) - r.net_worth] as const));
  let last = 0;
  return months.map((mo) => { const v = cum.get(mo); if (v != null) last = v; return last; });
}
