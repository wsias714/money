// The pure half of the project page's payments: which are done, and which charges could have paid one.
import type { Charge, PlanCharge, ProjectLine, ProjectPlan } from "./moneyTypes.ts";

/** Finished, as the desk says; an older file says only that nothing remains on a line that had an amount. */
export const isDone = (x: ProjectLine): boolean => x.done ?? (x.remaining <= 0 && x.amount > 0);

export const CANDIDATES = 8;
const RECENT_DAYS = 90, NEAR = 0.3;
/** Charges that could have paid this line: those tagged to the project but placed nowhere, then other recent ones, nearest in amount
 *  first. A charge already counted on a line is left out. Words typed narrow it by name or amount, and search every month; without
 *  any, only the 90 days up to `today` are offered: those near the amount, then the newest. */
export function candidates(plan: ProjectPlan, line: ProjectLine, charges: Charge[], q: string, today: string): PlanCharge[] {
  const used = new Set(plan.lines.flatMap((x) => (x.by ?? []).map((c) => c.i)));
  const tagged = plan.other ?? [], seen = new Set(tagged.map((c) => c.i));
  const words = q.trim().toLowerCase().replace(/[$,]/g, "").split(/\s+/).filter(Boolean);
  const from = words.length ? "" : new Date(Date.parse(`${today}T00:00:00Z`) - RECENT_DAYS * 86_400_000).toISOString().slice(0, 10);
  const rest = charges.filter((c) => c.i && c.a > 0 && c.d >= from && !used.has(c.i) && !seen.has(c.i))
    .map((c) => ({ i: c.i!, d: c.d, v: c.w ? `Zelle to ${c.w}` : c.v, a: c.a }));
  const hit = (c: PlanCharge) => words.every((w) => c.v.toLowerCase().includes(w) || String(Math.round(c.a)).startsWith(w) || c.a.toFixed(2).startsWith(w));
  const off = (c: PlanCharge) => Math.abs(c.a - line.remaining);
  const close = (c: PlanCharge) => off(c) <= NEAR * line.remaining;
  const near = (a: PlanCharge, b: PlanCharge) => Number(close(b)) - Number(close(a)) || (close(a) ? off(a) - off(b) : 0) || b.d.localeCompare(a.d);
  return [...tagged.filter(hit).sort(near), ...rest.filter(hit).sort(near)].slice(0, CANDIDATES);
}
