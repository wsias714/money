/* An account's deposits over time (the desk's `history`): windows, totals that say what they leave out, years and months. No DOM. */
import type { AccountHistory } from "./moneyTypes.ts";

/** Where the chart starts by default: the first month of the deposit record, but never later than 24 months back (as far as the history goes). */
export function defaultStart(h: AccountHistory): number {
  const two = Math.max(0, h.months.length - 24);
  const rec = h.from ? h.months.indexOf(h.from) : -1;
  return rec >= 0 ? Math.min(rec, two) : two;
}

export interface Total { total: number | null; employer: number; gaps: string[] }
/** Money put in (or taken out) from month `start` on. `gaps` are the months with no record, which the total leaves out; null when none is on record. */
export function totalSince(h: AccountHistory, key: "in" | "out", start = 0): Total {
  let total = 0, employer = 0, known = 0;
  const gaps: string[] = [];
  for (let i = Math.max(0, start); i < h.months.length; i++) {
    const v = h[key][i];
    if (v == null) gaps.push(h.months[i]);
    else { total += v; known++; if (key === "in") employer += h.employer?.[i] ?? 0; }
  }
  return { total: known ? total : null, employer, gaps };
}

export interface YearRow { year: string; in: number | null; out: number | null; employer: number; end: number | null; part: boolean }
/** One row per calendar year that has a deposit record, newest first. `part`: some of its months up to now have none. */
export function yearRows(h: AccountHistory): YearRow[] {
  const years = [...new Set(h.months.map((m) => m.slice(0, 4)))];
  return years.map((year) => {
    const at = h.months.map((m, i) => (m.startsWith(year) ? i : -1)).filter((i) => i >= 0);
    const known = at.filter((i) => h.in[i] != null);
    const sum = (xs: (number | null)[] | undefined) => known.reduce((a, i) => a + (xs?.[i] ?? 0), 0);
    const ends = at.map((i) => h.value[i]).filter((v): v is number => v != null);
    // a year that opens the axis part way through is a part year too, unless that is when the account opened
    const late = year === years[0] && !h.opened && !h.months[0].endsWith("-01");
    return { year, in: known.length ? sum(h.in) : null, out: known.length ? sum(h.out) : null, employer: sum(h.employer), end: ends.length ? ends[ends.length - 1] : null,
      part: known.length < at.length || late };
  }).filter((r) => r.in != null).reverse();
}

export interface MonthFlow { month: string; in: number; out: number }
/** The months in which money crossed the account's edge, newest first. */
export function flowMonths(h: AccountHistory): MonthFlow[] {
  return h.months.map((month, i) => ({ month, in: h.in[i] ?? 0, out: h.out[i] ?? 0 })).filter((r) => r.in || r.out).reverse();
}

/** Runs of months with no deposit record, as [first, last] indexes from `start` on. */
export function noRecord(h: AccountHistory, start = 0): [number, number][] {
  const out: [number, number][] = [];
  for (let i = start; i < h.months.length; i++) {
    if (h.in[i] != null) continue;
    const last = out[out.length - 1];
    if (last && last[1] === i - 1) last[1] = i;
    else out.push([i, i]);
  }
  return out;
}
