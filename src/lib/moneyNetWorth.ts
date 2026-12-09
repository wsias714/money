// Pure helpers for the Net worth view: the forecast's year-ends, what the plans take off it, and the balance sheet's groups.
import type { BalanceLine, MoneyFile, NetWorthPath, PlanState } from "./moneyTypes.ts";
import { simulate } from "./moneyEngine.ts";

/** Index into the forecast months of the December `years` years after the last actual month (the path starts the month after it). */
export const yearIndex = (path: NetWorthPath, years: number) => Math.min(path.months.length - 1, Math.max(0, years * 12 - 1));
export const yearLabel = (path: NetWorthPath, years: number) => { const m = path.months[yearIndex(path, years)] ?? ""; return m ? `Dec ${m.slice(0, 4)}` : ""; };

/** Dollars the plans and budget changes take out of cash by each forecast month (the same arithmetic the Outlook uses), carried
    forward after the 24 months the plans cover: money spent does not come back. Zero everywhere when there are no plans. */
export function planDelta(m: MoneyFile, plan: PlanState, months: string[]): number[] {
  const rows = simulate(m, plan);
  const base = new Map((m.forecast?.months ?? []).map((r) => [r.month, r.net_worth] as const));
  const cum = new Map(rows.map((r) => [r.month, (base.get(r.month) ?? r.net_worth) - r.net_worth] as const));
  let last = 0;
  return months.map((mo) => { const v = cum.get(mo); if (v != null) last = v; return last; });
}

export interface GroupRow { name: string; side: "asset" | "debt"; now: number; lines: BalanceLine[] }
/** The balance sheet's groups in the desk's order (the order the lines come in), with each group's lines and total. */
export function groupsOf(lines: BalanceLine[]): GroupRow[] {
  const out: GroupRow[] = [];
  for (const l of lines) {
    let g = out.find((x) => x.name === l.group && x.side === l.side);
    if (!g) { g = { name: l.group, side: l.side, now: 0, lines: [] }; out.push(g); }
    g.now += l.value; g.lines.push(l);
  }
  return out.map((g) => ({ ...g, now: Math.round(g.now * 100) / 100 }));
}
