/** Spending against the year: what was spent, what was planned, what stands out and what is coming. No DOM, so node can test it. */
import type { MoneyFile, SpendWindow, WindowRow } from "./moneyTypes.ts";

export interface Category {
  name: string; spent: number; target: number; expected: number; diff: number; last30: number;
  month: { spent: number; target: number; expected: number };                   // the month in progress, by the same plan
  source: "budget" | "last year" | "usual payment"; oneOff: number;            // how much of last year was left out of the target as a one-off
}

export const amountIn = (w: SpendWindow | undefined, name: string): number => w?.rows.find((r) => r.name === name)?.a ?? 0;

const median = (v: number[]) => {
  const s = [...v].sort((a, b) => a - b), mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
};

/** Last year's months with one-off spikes (over 3 times the median month, and over 5,000 above it) swapped for the median. A month with
 *  more money back than spent first gives it to the months before it, where it was spent: nobody plans to be refunded again. */
export function typicalMonths(values: number[]): number[] {
  const net = [...values];
  for (let i = net.length - 1; i >= 0; i--) if (net[i] < 0) { if (i > 0) net[i - 1] += net[i]; net[i] = 0; }
  const mid = median(net);
  return net.map((v) => (v > mid * 3 && v - mid > 5000 ? mid : v));
}

/** Every category against its target for the year in the file. A budget set in Plan is the target; else last year without
 *  its one-offs. "Expected" is where the target should be by the file's date: a budget evenly, last year by its own months. */
export function yearView(m: MoneyFile, budgets: Record<string, number> = {}) {
  const data = m.savings_review?.composition?.months;
  if (!data || !data.current.length) return null;
  const last = data.current[data.current.length - 1];
  const day = Number(last.to.slice(8, 10)), monthDays = new Date(Date.UTC(Number(last.to.slice(0, 4)), Number(last.to.slice(5, 7)), 0)).getUTCDate();
  const elapsed = (data.current.length - 1 + day / monthDays) / 12;
  const keyOf = new Map(m.spend.lines.map((l) => [l.name, l.key]));
  const names = new Set([...data.current, ...data.prior].flatMap((w) => w.rows.map((r) => r.name)));
  const d30 = m.savings_review?.composition?.d30;
  const categories: Category[] = [...names].map((name) => {
    const prior = data.prior.map((w) => amountIn(w, name));
    // a loan payment is the same every month: its usual one, twelve times, even if the loan began partway through last year
    const paid = prior.slice(-6).filter((v) => v > 0);
    const level = name === "Mortgage" && paid.length ? median(paid) : null;
    const typical = level != null ? prior.map(() => level) : typicalMonths(prior);
    const spent = data.current.reduce((t, w) => t + amountIn(w, name), 0);
    const budget = budgets[keyOf.get(name) ?? ""];
    const sum = (v: number[]) => v.reduce((t, x) => t + x, 0);
    const target = budget ?? sum(typical);
    const n = data.current.length;
    // a loan is paid in one go: once this month's payment is in, the whole month is expected, not the days gone by
    const thisMonth = level != null ? Math.min(level, amountIn(data.current[n - 1], name)) : (typical[n - 1] ?? 0) * (day / monthDays);
    const expected = budget != null ? budget * elapsed : sum(typical.slice(0, n - 1)) + thisMonth;
    const monthTarget = budget != null ? budget / 12 : typical[n - 1] ?? 0;
    const month = { spent: amountIn(data.current[n - 1], name), target: monthTarget, expected: budget != null ? monthTarget * (day / monthDays) : thisMonth };
    return { name, spent, target, expected, month, diff: spent - expected, last30: amountIn(d30, name),
      source: budget != null ? "budget" as const : level != null ? "usual payment" as const : "last year" as const,
      oneOff: budget != null || level != null ? 0 : sum(prior) - sum(typical) };
  }).filter((c) => Math.abs(c.spent) >= 1 || Math.abs(c.month.spent) >= 1 || c.target >= 1).sort((a, b) => b.spent - a.spent);
  const total = (k: "spent" | "target" | "expected") => categories.reduce((t, c) => t + c[k], 0);
  return { year: data.year, through: last.to, categories, spent: total("spent"), target: total("target"), expected: total("expected") };
}

/** The month in progress against its share of the same plan: a twelfth of a budget, else the same month last year without its one-offs. */
export function monthView(m: MoneyFile, budgets: Record<string, number> = {}) {
  const view = yearView(m, budgets);
  if (!view) return null;
  const total = (k: "spent" | "target" | "expected") => view.categories.reduce((t, c) => t + c.month[k], 0);
  // what moved the month: the categories furthest from where they usually are by this date
  const movers = view.categories.map((c) => ({ name: c.name, diff: c.month.spent - c.month.expected })).filter((c) => Math.abs(c.diff) >= 100)
    .sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff)).slice(0, 3);
  return { month: view.through.slice(0, 7), through: view.through, spent: total("spent"), target: total("target"), expected: total("expected"), movers };
}

/** Over the year's pace by 500 and a tenth, or the last 30 days at least 1.5 times a planned month and 500 over it. */
export const offPlan = (categories: Category[]) => categories.filter((c) =>
  (c.diff >= 500 && c.diff >= c.expected * 0.1) || (c.last30 >= (c.target / 12) * 1.5 && c.last30 - c.target / 12 >= 500))
  .sort((a, b) => b.diff - a.diff);

export interface Upcoming { date: string; name: string; amount: number; from: "plan" | "tax" | "bill"; details: [string, string][] }

/** Cash going out in the next `days`: plan payments, tax estimates and bills that come less often than monthly. Monthly
 *  and more frequent bills are returned apart, as one line's worth. */
export function comingUp(m: MoneyFile, through: string, days = 90) {
  const start = through.slice(0, 10), end = new Date(Date.parse(`${start}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
  const inWindow = (d: string) => (d.length === 7 ? d >= start.slice(0, 7) && d <= end.slice(0, 7) : d >= start && d <= end);
  const items: Upcoming[] = [];
  for (const p of m.project_plans ?? []) if (p.status === "active") for (const l of p.lines) {
    if (!l.in && l.remaining > 0 && (l.late || inWindow(l.date)))
      items.push({ date: l.date, name: `${p.name}: ${l.label}`, amount: l.remaining, from: "plan", details: [["Plan", p.name], ["Payment", l.label], ["State", l.late ? "late" : l.state]] });
  }
  for (const b of m.bills ?? []) if (inWindow(b.date)) items.push({ date: b.date, name: b.name, amount: b.amount, from: "tax", details: [["Kind", b.kind]] });
  const frequent = ["weekly", "biweekly", "monthly"];
  const monthly = (m.recurring ?? []).filter((r) => frequent.includes(r.cadence));
  for (const r of m.recurring ?? []) if (!frequent.includes(r.cadence) && inWindow(r.next))
    items.push({ date: r.next, name: r.name, amount: r.amount, from: "bill", details: [["How often", r.cadence], ["Last paid", r.last]] });
  return { items: items.sort((a, b) => a.date.localeCompare(b.date)), monthly: [...monthly].sort((a, b) => b.per_month - a.per_month) };
}

export interface Merchant { name: string; total: number; charges: (WindowRow & { category: string })[] }

/** Merchants whose name holds the text, over this year and last, biggest first. */
export function findMerchants(m: MoneyFile, text: string): Merchant[] {
  const q = text.trim().toLowerCase();
  const data = m.savings_review?.composition?.months;
  if (q.length < 2 || !data) return [];
  const found = new Map<string, Merchant>();
  for (const w of [...data.prior, ...data.current]) for (const r of w.rows) for (const c of r.rows) {
    if (c.v === "Monthly share and adjustments" || !c.v.toLowerCase().includes(q)) continue;
    const hit = found.get(c.v) ?? { name: c.v, total: 0, charges: [] };
    hit.total += c.a;
    hit.charges.push({ ...c, category: r.name });
    found.set(c.v, hit);
  }
  return [...found.values()].sort((a, b) => b.total - a.total);
}

/** `target` is the whole month's figure; `expected` is where it should be by now (the whole figure once the month is over). */
export interface MonthCategory { name: string; spent: number; target: number | null; expected: number | null; rows: WindowRow[] }

/** Every month the file holds, oldest first: last year's, then this year's up to the one in progress. */
export const spendMonths = (m: MoneyFile): SpendWindow[] => {
  const d = m.savings_review?.composition?.months;
  return d ? [...d.prior, ...d.current] : [];
};

/** One month by category, biggest first. The target is a twelfth of a budget set in Plan, else the same month a year before without
 *  its one-offs; a month with neither has none. A category with a target and nothing spent stays, so it can be seen untouched. */
export function monthCategories(m: MoneyFile, at: number, budgets: Record<string, number> = {}) {
  const d = m.savings_review?.composition?.months, all = spendMonths(m), w = all[at];
  if (!d || !w) return null;
  const keyOf = new Map(m.spend.lines.map((l) => [l.name, l.key]));
  const inYear = at - d.prior.length;   // 0 is January of this year; below 0 is last year
  const names = new Set([...w.rows.map((r) => r.name), ...(inYear >= 0 ? d.prior[inYear]?.rows.map((r) => r.name) ?? [] : [])]);
  const open = at === all.length - 1;
  const plan = open ? new Map(yearView(m, budgets)?.categories.map((c) => [c.name, c.month])) : null;   // the month in progress: the very figures Home shows
  const categories: MonthCategory[] = [...names].map((name) => {
    const budget = budgets[keyOf.get(name) ?? ""];
    const before = inYear >= 0 && d.prior.length === 12 ? typicalMonths(d.prior.map((p) => amountIn(p, name)))[inYear] : null;
    const target = plan?.get(name)?.target ?? (budget != null ? budget / 12 : before);
    return { name, spent: amountIn(w, name), target, expected: plan?.get(name)?.expected ?? target, rows: w.rows.find((r) => r.name === name)?.rows ?? [] };
  }).filter((c) => Math.abs(c.spent) >= 1 || (c.target ?? 0) >= 1).sort((a, b) => b.spent - a.spent);
  const sum = (f: (c: MonthCategory) => number) => categories.reduce((t, c) => t + f(c), 0);
  const targets = categories.some((c) => c.target != null);
  const budgeted = categories.some((c) => budgets[keyOf.get(c.name) ?? ""] != null);
  return { month: w.to.slice(0, 7), to: w.to, open, categories, spent: sum((c) => c.spent), target: targets ? sum((c) => c.target ?? 0) : null,
    against: budgeted ? "your budgets and last year" : "the same month last year" };
}
