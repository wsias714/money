/* Plan > Tax, the year-end priority list: the small sums and ordering behind the card (MoneyDeferrals.tsx). The rows and their
   order come from the desk; nothing here decides a priority. */
import type { DeferralList, DeferralRow } from "./moneyTypes.ts";

/** Whole days from `today` to `due`, both YYYY-MM-DD: 0 is today, negative is past. */
export function daysLeft(due: string, today: string): number {
  const at = (d: string) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
  return Math.round((at(due) - at(today)) / 86_400_000);
}

/** "due today", "7 days left", "passed". */
export function dueWords(due: string, today: string): string {
  const n = daysLeft(due, today);
  return n < 0 ? "passed" : n === 0 ? "due today" : n === 1 ? "1 day left" : `${n} days left`;
}

/** Rows still to act on, grouped by deadline (earliest first, the desk's order within a date), and the rows already finished. */
export function groups(list: DeferralList): { open: [string, DeferralRow[]][]; done: DeferralRow[] } {
  const by = new Map<string, DeferralRow[]>();
  for (const r of list.rows) if (r.state !== "done") by.set(r.due, [...(by.get(r.due) ?? []), r]);
  return { open: [...by].sort(([a], [b]) => a.localeCompare(b)), done: list.rows.filter((r) => r.state === "done") };
}

/** The lowest month-end cash in the forecast and when, from the app's own simulation (every saved plan counted). */
export function lowPoint(rows: { month: string; cash: number }[]): { month: string; cash: number } | null {
  return rows.length ? rows.reduce((a, b) => (b.cash < a.cash ? b : a)) : null;
}

/** Cash in hand, less what is held back, less what the list puts away. */
export function cashLeft(cash: NonNullable<DeferralList["cash"]>): number {
  const sum = (a: { amount: number }[]) => a.reduce((s, x) => s + x.amount, 0);
  return Math.round(sum(cash.have) - sum(cash.hold) - sum(cash.put));
}
