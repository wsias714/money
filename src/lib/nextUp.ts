/** Home's "Next up": the dated money jobs, soonest first. Tax to-dos, tax payments, large bills that are not monthly, and project
 *  payments. Nothing here is computed beyond picking and ordering; the figures are the desk's. No DOM, so node can test it. */
import { daysLeft } from "./deferrals.ts";
import { lineKey, matchSteps } from "./whereItGoes.ts";
import type { DeferralRow, MoneyFile } from "./moneyTypes.ts";

export type Next =
  | { k: "todo"; key: string; date: string; title: string; amount: number | null; row: DeferralRow }
  | { k: "tax"; key: string; date: string; title: string; amount: number }
  | { k: "bill"; key: string; date: string; title: string; amount: number; vendor: string }
  | { k: "plan"; key: string; date: string; title: string; amount: number; late: boolean; undated: boolean };

/** How far ahead each kind is shown: a tax job needs more notice than a payment. */
const AHEAD = { todo: 30, other: 14 };
/** A bill this size, paid less often than monthly, is the kind that surprises. */
export const LARGE = 500;
const OFTEN = new Set(["weekly", "biweekly", "monthly"]);

/** A plan line's name without its working notes: what is in brackets, and after the first colon or semicolon. */
export const shortLabel = (label: string): string => label.replace(/\s*\([^)]*\)?/g, "").split(/[;:](?:\s|$)/)[0].trim() || label;

/** The day a project payment is shown on. One dated only by its month is taken as the 15th; once that has passed it sits a week ahead,
 *  until a day is set or it is dropped. */
export function dueDay(date: string, today: string): string {
  if (date.length !== 7) return date;
  if (`${date}-15` >= today) return `${date}-15`;
  return new Date(Date.parse(`${today}T00:00:00Z`) + 7 * 86_400_000).toISOString().slice(0, 10);
}

export function nextUp(m: MoneyFile, today: string): Next[] {
  const soon = (date: string, days: number) => daysLeft(date, today) >= 0 && daysLeft(date, today) <= days;
  const out: Next[] = [];
  for (const r of m.tax?.priorities?.rows ?? []) {
    // a row ticked today stays, so the tick can be taken back; a passed one is kept for a week so it is not missed in silence
    const n = daysLeft(r.due, today);
    if (r.state === "done" || (r.sent && r.sent !== today) || n < -7 || n > AHEAD.todo) continue;
    out.push({ k: "todo", key: `todo-${r.id}`, date: r.due, title: r.account, amount: r.move || null, row: r });
  }
  for (const b of m.bills ?? []) if (soon(b.date, AHEAD.other)) out.push({ k: "tax", key: `tax-${b.date}-${b.name}`, date: b.date, title: b.name, amount: b.amount });
  for (const b of m.recurring ?? []) if (b.amount >= LARGE && !OFTEN.has(b.cadence) && soon(b.next, AHEAD.other)) {
    out.push({ k: "bill", key: `bill-${b.name}-${b.cadence}`, date: b.next, title: b.name, amount: b.amount, vendor: b.vendor ?? b.name });
  }
  const paidBy = m.tax?.priorities ? matchSteps(m).byLine : new Map<string, DeferralRow[]>();
  for (const p of m.project_plans ?? []) if (p.status === "active") p.lines.forEach((x, i) => {
    const undated = x.date.length === 7, date = dueDay(x.date, today);
    if (x.in || x.remaining <= 0 || !((x.late && !undated) || soon(date, AHEAD.other))) return;
    const todo = out.find((o) => o.k === "todo" && paidBy.get(lineKey(p, x))?.some((r) => r.id === o.row.id));
    if (todo) { if (x.date.length > 7 && x.date < todo.date) todo.date = x.date; return; }   // one row, with the tick, on the earlier date
    out.push({ k: "plan", key: `plan-${p.id}-${i}`, date, title: `${p.name}: ${shortLabel(x.label)}`, amount: x.remaining, late: x.late && !undated, undated });
  });
  return out.sort((a, b) => a.date.localeCompare(b.date));
}
