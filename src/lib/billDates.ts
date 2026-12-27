/** Spending > Bills by date: what is about to leave, what already has this month, and what looks wrong. The desk gives each bill its
 *  last and next date; nothing tracks payment (they are autopay), so "paid" means the bank shows this month's charge. No DOM. */
import type { Bill, MoneyFile, RecurringBill } from "./moneyTypes.ts";

export type Slot = "missing" | "week" | "month" | "next" | "later";
export interface DueRow { key: string; slot: Slot; date: string; name: string; amount: number; kind: string; vendor?: string; higher?: number }
export interface PaidRow { key: string; date: string; name: string; amount: number; kind: string; vendor?: string; higher?: number }

const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const nextMonth = (ym: string) => { const [y, m] = ym.split("-").map(Number); return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`; };

export function billsByDate(m: MoneyFile, today: string): { due: DueRow[]; paid: PaidRow[]; leftThisMonth: number } {
  const month = today.slice(0, 7), after = nextMonth(month), charges = m.spend?.charges ?? [];
  const slot = (date: string): Slot => date <= addDays(today, 7) ? "week" : date.startsWith(month) ? "month" : date.startsWith(after) ? "next" : "later";
  /** How far the last charge ran over the bill's usual amount, when it is more than 10% and $5. */
  const higher = (b: RecurringBill): number | undefined => {
    const usual = b.avg ?? 0, last = charges.find((c) => c.d === b.last && c.v === (b.vendor ?? b.name))?.a;
    return last != null && usual > 0 && last - usual > Math.max(5, usual * 0.1) ? Math.round((last - usual) * 100) / 100 : undefined;
  };
  const due: DueRow[] = [], paid: PaidRow[] = [];
  for (const b of m.recurring ?? []) {
    const key = `${b.name}-${b.cadence}`, base = { key, name: b.name, kind: b.kind ?? "Other", vendor: b.vendor ?? b.name };
    // three days' grace: a charge can post after its date
    due.push({ ...base, date: b.next, amount: b.amount, slot: b.next < addDays(today, -3) ? "missing" : slot(b.next) });
    // a weekly or two-weekly bill leaves more than once before the month is out
    const step = b.cadence === "weekly" ? 7 : b.cadence === "biweekly" ? 14 : 0;
    if (step && b.next >= addDays(today, -3)) for (let d = addDays(b.next, step); d.startsWith(month); d = addDays(d, step))
      due.push({ ...base, key: `${key}-${d}`, date: d, amount: b.amount, slot: slot(d) });
    if (b.last.startsWith(month)) paid.push({ ...base, key: `paid-${key}`, date: b.last, amount: b.amount, higher: higher(b) });
  }
  (m.bills ?? []).forEach((b: Bill, i) => { if (b.date >= today) due.push({ key: `bill-${i}-${b.date}`, name: b.name, kind: b.kind, date: b.date, amount: b.amount, slot: slot(b.date) }); });
  due.sort((a, b) => a.date.localeCompare(b.date) || b.amount - a.amount);
  paid.sort((a, b) => b.date.localeCompare(a.date));
  const leftThisMonth = due.filter((d) => d.slot !== "missing" && d.date.startsWith(month) && d.date >= today).reduce((s, d) => s + d.amount, 0);
  return { due, paid, leftThisMonth };
}
