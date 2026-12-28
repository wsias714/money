// The pure half of editing a project plan: what is sent, and what is wrong with it before it is.
import type { PlanLineEdit } from "./inbox.ts";

type Typed = { n?: number; label: string; date: string; amount: string; low: string; high: string; state: string; in?: boolean };
const num = (s: string) => (s.trim() === "" ? NaN : Number(s));

export const lineEdits = (rows: Typed[]): PlanLineEdit[] => rows.map((r) => ({
  ...(r.n == null ? { label: r.label.trim(), ...(r.in ? { in: true } : {}) } : { n: r.n }),
  date: r.date, amount: num(r.amount), low: num(r.low), high: num(r.high), state: r.state }));

/** A payment's date from a month and, if picked, a day (kept inside the month). "" without a month. */
export function joinDate(month: string, day: string): string {
  if (!month) return "";
  if (!day) return month;
  const last = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();
  return `${month}-${String(Math.min(Number(day), last)).padStart(2, "0")}`;
}

/** "" when the desk would accept it. Money out in a live plan needs low <= likely <= high. */
export function editProblem(status: string, lines: PlanLineEdit[]): string {
  for (const [i, x] of lines.entries()) {
    const at = `Payment ${i + 1}`;
    if (x.n == null && !x.label) return `${at} needs a name.`;
    if (!/^\d{4}-\d{2}(-\d{2})?$/.test(x.date)) return `${at} needs a month.`;
    if (![x.amount, x.low, x.high].every((v) => Number.isFinite(v) && v >= 0)) return `${at} needs low, likely and high figures.`;
    if ((status === "idea" || status === "active") && !x.in && x.state !== "paid" && !(x.low <= x.amount && x.amount <= x.high)) return `${at}: low cannot be above likely, nor likely above high.`;
  }
  return "";
}
