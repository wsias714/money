/** The five-week calendar: what leaves and what arrives, day by day. The desk's dates and amounts; the only thing worked out here is which
 *  days a repeating bill or payday falls on. No DOM, so node can test it. */
import { matchSteps, lineKey } from "./whereItGoes.ts";
import { dueDay, shortLabel } from "./nextUp.ts";
import type { DeferralRow, MoneyFile } from "./moneyTypes.ts";
import type { Owed } from "./owed.ts";

/** What a tap on the item opens. */
export type Opens = { k: "bill"; name: string; cadence: string } | { k: "plan"; id: string } | { k: "todo" } | { k: "pay" } | { k: "owed"; o: Owed };
export interface CalItem { date: string; name: string; amount: number; kind: "bill" | "project" | "tax" | "todo" | "payday" | "due-in"; in?: boolean; paid?: boolean; undated?: boolean; open: Opens }

const DAY = 86_400_000;
const at = (d: string) => Date.parse(`${d}T00:00:00Z`);
export const addDays = (d: string, n: number) => new Date(at(d) + n * DAY).toISOString().slice(0, 10);
/** The same day a month on, kept inside the month (the 31st becomes the 30th or 28th). */
const addMonth = (d: string, day: number) => {
  const y = Number(d.slice(0, 4)), m = Number(d.slice(5, 7)), last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(day, last))).toISOString().slice(0, 10);
};

/** Whole weeks from the Sunday of today's week. */
export function gridDays(today: string, weeks = 5): string[] {
  const start = addDays(today, -new Date(at(today)).getUTCDay());
  return Array.from({ length: weeks * 7 }, (_, i) => addDays(start, i));
}

/** How dark a day is: nothing, under 500, under 3,000, or more. */
export const level = (out: number): 0 | 1 | 2 | 3 => (out <= 0 ? 0 : out < 500 ? 1 : out < 3000 ? 2 : 3);

/** Paydays from the pay already deposited: a source with two deposits 13 to 15 days apart is paid every two weeks, counted from the
 *  earlier one. The amount is its usual deposit, leaving out any over twice the smallest (a bonus). */
export function paydays(m: MoneyFile, from: string, to: string): CalItem[] {
  const out: CalItem[] = [];
  for (const source of m.savings_review?.money_in?.deposits ?? []) {
    const rows = [...(source.rows ?? [])].filter((r) => r.a > 0).sort((a, b) => a.d.localeCompare(b.d));
    const anchor = rows.find((r) => rows.some((s) => { const gap = (at(s.d) - at(r.d)) / DAY; return gap >= 13 && gap <= 15; }))?.d;
    if (!anchor) continue;
    const small = Math.min(...rows.map((r) => r.a)), usual = rows.filter((r) => r.a <= small * 2).map((r) => r.a);
    const amount = usual.reduce((s, a) => s + a, 0) / usual.length;
    let d = anchor;
    while (d < from) d = addDays(d, 14);
    for (; d <= to; d = addDays(d, 14)) if (!rows.some((r) => Math.abs(at(r.d) - at(d)) <= 2 * DAY)) out.push({ date: d, name: source.name, amount, kind: "payday", in: true, open: { k: "pay" } });
  }
  return out;
}

export interface Calendar { days: string[]; byDay: Map<string, CalItem[]>; out: number; in: number }

export function calendar(m: MoneyFile, today: string, owed: Owed[] = [], weeks = 5): Calendar {
  const days = gridDays(today, weeks), from = days[0], to = days[days.length - 1];
  const items: CalItem[] = [], inside = (d: string) => d >= from && d <= to;
  for (const b of m.recurring ?? []) {
    const step = b.cadence === "weekly" ? 7 : b.cadence === "biweekly" ? 14 : 0, day = Number(b.next.slice(8, 10));
    const one = (date: string, paid?: boolean) => inside(date) && items.push({ date, name: b.name, amount: b.amount, kind: "bill", paid, open: { k: "bill", name: b.name, cadence: b.cadence } });
    if (b.last < today && b.last !== b.next) one(b.last, true);
    // a date more than three days gone with no charge is a missed bill, which the Bills screen lists
    if (b.next < addDays(today, -3)) continue;
    one(b.next);
    if (step) for (let d = addDays(b.next, step); d <= to; d = addDays(d, step)) one(d);
    else if (b.cadence === "monthly") for (let d = addMonth(b.next, day); d <= to; d = addMonth(d, day)) one(d);
  }
  for (const b of m.bills ?? []) if (inside(b.date) && b.date >= today) items.push({ date: b.date, name: b.name, amount: b.amount, kind: "tax", open: { k: "todo" } });

  const rows = m.tax?.priorities?.rows ?? [], paidBy = m.tax?.priorities ? matchSteps(m).byLine : new Map<string, DeferralRow[]>();
  const todos = new Map(rows.filter((r) => r.state !== "done" && r.state !== "optional" && !r.sent && (r.move ?? 0) > 0)
    .map((r) => [r.id, { date: r.due, name: r.account, amount: r.move!, kind: "todo", open: { k: "todo" } } as CalItem]));
  for (const p of m.project_plans ?? []) if (p.status === "active") for (const x of p.lines) {
    if (x.remaining <= 0) continue;
    if (!x.in) {
      // a to-do and the plan line that pays it are one payment, on the earlier date; one ticked as sent has left
      const matched = paidBy.get(lineKey(p, x)) ?? [];
      if (matched.some((r) => r.sent)) continue;
      // only a to-do on this calendar can stand for the line: a later deadline must not take the payment off it
      const todo = matched.map((r) => todos.get(r.id)).find((t) => t && t.date <= to);
      if (todo) { if (x.date.length > 7 && x.date < todo.date) todo.date = x.date; continue; }
    }
    items.push({ date: dueDay(x.date, today), name: `${p.name}: ${shortLabel(x.label)}`, amount: x.remaining, kind: x.in ? "due-in" : "project", in: x.in, undated: x.date.length === 7, open: { k: "plan", id: p.id } });
  }
  items.push(...[...todos.values()].filter((t) => t.date <= to));
  for (const o of owed) if (!o.got) items.push({ date: o.by, name: o.merchant, amount: o.amount, kind: "due-in", in: true, open: { k: "owed", o } });
  items.push(...paydays(m, today, to));

  const byDay = new Map<string, CalItem[]>();
  for (const x of items) if (inside(x.date)) byDay.set(x.date, [...(byDay.get(x.date) ?? []), x]);
  for (const list of byDay.values()) list.sort((a, b) => Number(!!a.in) - Number(!!b.in) || b.amount - a.amount);
  const ahead = [...byDay].filter(([d]) => d >= today).flatMap(([, l]) => l);
  const sum = (incoming: boolean) => ahead.filter((x) => !!x.in === incoming && !x.paid).reduce((s, x) => s + x.amount, 0);
  return { days, byDay, out: sum(false), in: sum(true) };
}
