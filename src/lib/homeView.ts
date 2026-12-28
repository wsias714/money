/** What the Home screen's cards show, worked out from the desk's file. No DOM here, so node can test it. */
import { isTransfer } from "./transfers.ts";
import type { MoneyFile, SpendWindow, WindowRow } from "./moneyTypes.ts";

export type Window = "30" | "90" | "365";
export interface Slice { name: string; value: number; charges: WindowRow[]; parts: { name: string; value: number; charges: WindowRow[] }[] }

/** The fixed payments the "without mortgage and childcare" view leaves out (the desk's sub-category names). */
export const FIXED = ["Mortgage", "Nanny Payment"];
export const MONEY_BACK = "Money back";
const OTHER = ["Other", "Other adjustments"];

/** The last `n` full months, oldest first: this year's before the month in progress, filled from last year. Null without them. */
export function fullMonths(m: MoneyFile, n: number): SpendWindow[] | null {
  const data = m.savings_review?.composition?.months;
  return data ? [...data.prior, ...data.current.slice(0, -1)].slice(-n) : null;
}

/** Spending by category for a window: the biggest `top` named, the rest as Other. Null when the file has nothing for it.
 *  3 and 12 months are the desk's own averages times the months, the figure the category page shows; the monthly windows bring the charges.
 *  The total is the desk's: categories with more money back than spent come off it, in one last slice below zero that the ring leaves out. */
export function donutSlices(m: MoneyFile, window: Window, flexOnly: boolean, top = 5): { total: number; slices: Slice[] } | null {
  const c = m.savings_review?.composition;
  let rows: { name: string; value: number; charges: Slice["charges"] }[];
  if (window === "30") {
    if (!c?.d30) return null;
    rows = c.d30.rows.map((r) => ({ name: r.name, value: r.a, charges: r.rows }));
  } else {
    if (!c) return null;
    const months = window === "90" ? 3 : 12;
    const full = fullMonths(m, months) ?? [];
    rows = [...c.needs, ...c.disc].map((r) => ({ name: r.name, value: r[window === "90" ? "m3" : "m12"] * months,
      charges: full.flatMap((w) => w.rows.find((x) => x.name === r.name)?.rows ?? []) }));
  }
  const byName = new Map<string, Slice>();
  for (const r of rows) {
    if (flexOnly && FIXED.includes(r.name)) continue;
    const name = OTHER.includes(r.name) ? "Other" : r.name;
    const s = byName.get(name) ?? { name, value: 0, charges: [], parts: [] };
    s.value += r.value;
    s.charges.push(...r.charges);
    byName.set(name, s);
  }
  const kept = [...byName.values()], all = kept.filter((s) => s.value >= 1).sort((a, b) => b.value - a.value);
  const named = all.filter((s) => s.name !== "Other"), head = named.slice(0, top);
  const rest = [...named.slice(top), ...all.filter((s) => s.name === "Other")];
  const fold = (name: string, xs: Slice[]) => { if (xs.length) head.push({ name, value: xs.reduce((t, s) => t + s.value, 0), charges: xs.flatMap((s) => s.charges),
    parts: xs.map((s) => ({ name: s.name, value: s.value, charges: s.charges })) }); };
  fold("Other", rest);
  fold(MONEY_BACK, kept.filter((s) => s.value <= -1).sort((a, b) => a.value - b.value));
  return { total: kept.reduce((t, s) => t + s.value, 0), slices: head };
}

type Month = NonNullable<MoneyFile["savings_review"]>["monthly"][number];

/** The savings rate of the last 3 full months, against the last 12: saved over total pay, summed before dividing. */
export function savingsWindow(rows: Month[]) {
  const year = rows.slice(-12);
  const rate = (xs: Month[]) => {
    const den = xs.reduce((s, r) => s + r.den, 0);
    return den > 0 ? xs.reduce((s, r) => s + r.saved, 0) / den : null;
  };
  const rate3 = rate(year.slice(-3)), rate12 = rate(year);
  if (year.length < 3 || rate3 == null || rate12 == null) return null;
  return { rate3, rate12, months: year.map((r, i) => ({ month: r.month, rate: r.den > 0 ? r.saved / r.den : 0, lump: r.lump, last3: i >= year.length - 3 })) };
}

/** The charges of the last `days` days, newest first, transfers left out. The window ends at the file's date, or at a newer charge. */
export function recentDays<T extends { date: string; category: string }>(recent: T[], through: string, days = 7): T[] {
  const end = recent.reduce((latest, r) => (r.date > latest ? r.date : latest), through.slice(0, 10));
  const start = new Date(Date.parse(`${end}T00:00:00Z`) - (days - 1) * 86_400_000).toISOString().slice(0, 10);
  return recent.filter((r) => !isTransfer(r.category) && r.date >= start && r.date <= end).sort((a, b) => b.date.localeCompare(a.date));
}
