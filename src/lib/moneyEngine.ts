/* Money plan engine: pure functions over money.json and the editable plan (no DOM, testable under node).
   Ported from the Money prototype's sim / year / balSolve / allocFlags so the same inputs give the same results.
   The forecast itself is modelled by the exporter; this file only OVERLAYS the plan on it. */
import type { AllocFlag, BalanceResult, MoneyFile, PlanItem, PlanState, ProjectLine, ProjectPlan, SimRow, SpendLine, YearSummary } from "./moneyTypes.ts";

const sum = (a: number[]) => a.reduce((s, v) => s + v, 0);
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);

/** $12.3k style: under a thousand in dollars, then k, then M. */
export function fmtK(n: number): string {
  if (!Number.isFinite(n)) return "–";
  const a = Math.abs(n), s = n < 0 ? "-" : "";
  if (a >= 1e6) return `${s}$${(a / 1e6).toFixed(2)}M`;
  if (a >= 1000) return `${s}$${(a / 1000).toFixed(1)}k`;
  return `${s}$${Math.round(a)}`;
}
export const fmtPct = (x: number) => (Number.isFinite(x) ? `${Math.round(x * 100)}%` : "–");

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "2027-01" -> "Jan 27"; anything else is shown as given. */
export function monthLabel(ym: string): string {
  const m = /^(\d{4})-(\d{2})/.exec(ym ?? "");
  if (!m) return ym ?? "";
  return `${MON[Number(m[2]) - 1] ?? m[2]} ${m[1].slice(2)}`;
}

// ---- balance: two raters, a fair middle ----
export const WT = [0, 1.6, 2, 2.5, 3.1, 3.8];
export const LENS: Record<string, number> = { health: 1.2, memory: 1.15, time: 1.05, habit: 0.8 };
export const DEFAULT_RATING = 3;

/** The scored lines (need lines are not scored). */
export const scoredLines = (m: MoneyFile): SpendLine[] => (m.spend?.lines ?? []).filter((l) => l.layer !== "need");
/** Spent now per scored line: the typed override, else the last 12 months. */
export const spentNow = (m: MoneyFile, plan: PlanState) => scoredLines(m).map((l) => num(plan.now?.[l.key] ?? l.n12));
const rating = (plan: PlanState, key: string, p: 0 | 1) => {
  const r = plan.ratings?.[key]?.[p];
  return Math.max(0, Math.min(5, Math.round(num(r ?? DEFAULT_RATING))));
};

/** The assumptions the screens judge by: the plan's own value, else what the file carries, else the built-in default. */
export const DEFAULT_ASSUME = { drift: 5, cash: 5, floor: 35, usual: 20 };
export function assume(m: MoneyFile, plan: PlanState | undefined = m.plan) {
  const pos = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null);
  return {
    drift: pos(plan?.drift_pts) ?? pos(m.allocation?.drift_flag_pts) ?? DEFAULT_ASSUME.drift,
    cash: pos(plan?.cash_pct) ?? pos(m.allocation?.cash_flag_pct) ?? DEFAULT_ASSUME.cash,
    floor: typeof plan?.floor_pct === "number" && Number.isFinite(plan.floor_pct) ? Math.max(0, Math.min(100, plan.floor_pct)) : DEFAULT_ASSUME.floor,
    usual: pos(plan?.usual_pct) ?? DEFAULT_ASSUME.usual,
  };
}

export function balanceSolve(m: MoneyFile, plan: PlanState): BalanceResult {
  const lines = scoredLines(m), n = lines.length;
  const now = spentNow(m, plan);
  const inc = planYearBase(m).income;
  const needs = num(m.spend?.needs_12m);
  // the floor on saving is a share of total compensation, like the target: the cash that must still be saved once 401(k), HSA and employer deposits are counted
  const comp = num(m.year?.comp_regular);
  const saveFloor = comp > 0 ? (num(plan.min_save) / 100) * comp - num(m.year?.auto_saved) + num(m.year?.principal_neutral) : inc * num(plan.min_save) / 100;
  const floors = now.map((v) => (v * assume(m, plan).floor) / 100).concat(Math.max(0, saveFloor));
  const B = inc - needs;
  // with the habit lens off, rating everything the same gives back what is spent now
  const scale = now.map((v) => Math.max(v * 0.65, 500)).concat(Math.max(B - sum(now) - floors[n], inc * 0.05, 1));
  const weights = (p: 0 | 1) => {
    const raw = lines.map((l) => WT[rating(plan, l.key, p)] * (plan.lens ? LENS[l.kind] ?? 1 : 1))
      .concat(WT[Math.max(0, Math.min(5, Math.round(num(plan.later?.[p] ?? DEFAULT_RATING))))]);
    const t = sum(raw) || 1;
    return raw.map((w) => (w * raw.length) / t);
  };
  const value = (x: number[], w: number[]) => sum(x.map((v, i) => w[i] * scale[i] * Math.log(1 + Math.max(v - floors[i], 0) / scale[i])));
  const best = (w: number[]) => {
    if (B <= sum(floors)) return floors.slice();
    let lo = 1e-6, hi = 100;
    const at = (mu: number) => floors.map((f, i) => f + scale[i] * Math.max(w[i] / mu - 1, 0));
    for (let k = 0; k < 80; k++) {
      const mu = (lo + hi) / 2;
      if (sum(at(mu)) > B) lo = mu; else hi = mu;
    }
    return at(hi);
  };
  const w: [number[], number[]] = [weights(0), weights(1)];
  const solo: [number[], number[]] = [best(w[0]), best(w[1])];
  const base = w.map((x) => value(floors, x));
  const share = (x: number[], p: 0 | 1) => {
    const top = value(solo[p], w[p]) - base[p];
    return top > 0 ? (value(x, w[p]) - base[p]) / top : 1;
  };
  let pick: { x: number[]; g: [number, number]; gap: number } | null = null;
  for (let a = 0; a <= 200; a++) {
    const t = a / 200;
    const x = best(w[0].map((v, i) => t * v + (1 - t) * w[1][i]));
    const g: [number, number] = [share(x, 0), share(x, 1)];
    const gap = Math.abs(g[0] - g[1]);
    if (!pick || gap < pick.gap - 1e-9) pick = { x, g, gap };
  }
  return { solo, mid: pick!.x, share: pick!.g, income: inc, short: B < sum(floors) };
}

/** The budget in force per scored line: what was typed, otherwise the fair middle rounded to $100. */
export function budgetsInForce(m: MoneyFile, plan: PlanState, r = balanceSolve(m, plan)): number[] {
  return scoredLines(m).map((l, k) => (plan.budgets?.[l.key] != null ? num(plan.budgets[l.key]) : Math.round(r.mid[k] / 100) * 100));
}
/** Yearly change in spending when the budgets are in use (budgets minus the data's spent-now), else 0. */
export function budgetDelta(m: MoneyFile, plan: PlanState): number {
  if (!plan.use) return 0;
  return sum(budgetsInForce(m, plan)) - sum(scoredLines(m).map((l) => num(l.n12)));
}

// ---- year and forecast overlay ----
/** The calendar month a plan item sits in: its own ym, else the forecast month its count points at. */
export const itemMonth = (m: MoneyFile, x: PlanItem): string => x.ym ?? m.forecast?.months?.[x.m]?.month ?? "";
/** A picked month (a list index, -1 = the month in progress) kept inside a list that may have got shorter since it was picked. */
export const keepPick = (pick: number, length: number): number => Math.max(-1, Math.min(pick, length - 1));
/** Where the item falls in the forecast's 24 months; -1 when its month is before the forecast starts or beyond it. */
export const itemIndex = (m: MoneyFile, x: PlanItem): number => (m.forecast?.months ?? []).slice(0, 24).findIndex((r) => r.month === itemMonth(m, x));

/** Is a plan item inside the plan year? A past month of the year still counts (the year's budget is the whole year), and so
    does the month in progress even when the forecast starts after the year ends. Only a label that is not a year at all
    falls back to the first 12 forecast months. */
function inPlanYear(m: MoneyFile): (x: PlanItem) => boolean {
  const months = m.forecast?.months ?? [];
  const label = String(m.year?.label ?? "");
  const first12 = new Set(months.slice(0, 12).map((r) => r.month));
  return (x) => (/^\d{4}$/.test(label) ? itemMonth(m, x).startsWith(label) : x.ym ? first12.has(x.ym) : x.m < 12);
}

/** What is still due in the month in progress (after-tax income and spending), and which month that is. */
export const restOfMonth = (m: MoneyFile) => ({ month: String(m.current?.month ?? ""), income: num(m.current?.income_net), spend: num(m.current?.spend), lump: num(m.current?.lump_net) });
/** Split cash at the ceiling; the rest is the running brokerage surplus. */
export function surplus(m: MoneyFile, cash: number): { checking: number; brokerage: number } {
  return { checking: Math.min(cash, m.ceiling), brokerage: Math.max(0, cash - m.ceiling) };
}
/** Split this month's one-off pay after regular pay and spending have landed. */
export function lumpSplit(m: MoneyFile): { toChecking: number; toBrokerage: number } | null {
  const cur = restOfMonth(m);
  if (cur.lump === 0) return null;
  const before = m.cash_now + cur.income - cur.lump - cur.spend;
  const toChecking = Math.max(0, Math.min(m.ceiling - before, cur.lump));
  return { toChecking, toBrokerage: cur.lump - toChecking };
}
/** A plan item dated in the month in progress: before the first forecast month, but not yet in the past. */
export const isThisMonth = (m: MoneyFile, x: PlanItem): boolean => !!m.current?.month && itemMonth(m, x) === m.current.month;

/** One-off pay (bonus, LTIP, extra payments) in the plan year, after tax: what has landed plus what is still due this month. The
    planner leaves it out (it is forecasting); Outlook shows it. */
export function oneOffPay(m: MoneyFile): number {
  if (m.year?.parts) return 0;   // the whole-year figures already count it
  const cur = restOfMonth(m);
  const label = String(m.year?.label ?? "");
  return num(m.year?.lump_net) + (!!label && cur.month.startsWith(label) ? cur.lump : 0);
}

/** After-tax REGULAR income and usual spending for the plan year, with what is still due this month added when this month is in
    it (the month in progress is actuals so far in the file, which leaves out the rest of the pay). One-off pay is taken out of
    the income: a month-end bonus is no part of what a year of ordinary spending is planned against. */
export function planYearBase(m: MoneyFile): { income: number; usual: number } {
  const cur = restOfMonth(m);
  const label = String(m.year?.label ?? "");
  const curInYear = !m.year?.parts && !!label && cur.month.startsWith(label);
  return { income: num(m.year?.income_net) - num(m.year?.lump_net) + (curInYear ? cur.income - cur.lump : 0), usual: num(m.year?.usual_spend) + (curInYear ? cur.spend : 0) };
}

/** The file as the planner sees it for one year: the same data with that year's pay and spending totals. */
export const planFor = (m: MoneyFile, which: "this" | "next"): MoneyFile => (which === "next" && m.next_year ? { ...m, year: m.next_year } : m);
/** From October the year being planned is the next one. On the first days of January the newest bank row is still December's, but the file's year has moved on. */
export const defaultPlanYear = (m: MoneyFile): "this" | "next" =>
  (m.next_year && String(m.data_through).startsWith(String(m.year.label)) && Number(String(m.data_through).slice(5, 7)) >= 10 ? "next" : "this");

/** Payments still to make on active project plans that fall in the plan year. A late one belongs to the month in progress. */
export function projectsInYear(m: MoneyFile): { plan: string; label: string; date: string; amount: number }[] {
  const label = String(m.year?.label ?? ""), cur = restOfMonth(m).month;
  return activePlans(m).flatMap((p) => p.lines.filter((x) => !x.in && !x.keep && x.remaining > 0 && !!label && (x.late ? cur : x.date).startsWith(label))
    .map((x) => ({ plan: p.name, label: x.label, date: x.date, amount: x.remaining }))).sort((a, b) => a.date.localeCompare(b.date));
}

export function yearSummary(m: MoneyFile, plan: PlanState): YearSummary {
  const base = planYearBase(m);
  const income = base.income;
  const usual = base.usual + budgetDelta(m, plan);
  const inYear = inPlanYear(m);
  const items = sum((plan.plans ?? []).filter((x) => x.on && inYear(x)).map((x) => num(x.amt)));
  const projects = sum(projectsInYear(m).map((x) => x.amount));
  const planned = items + projects;
  // One definition of the savings rate everywhere (Wade 12-09): saved of total compensation. The saving that happens on its own (401(k) and HSA from pay,
  // employer deposits) is in the numerator, the mortgage principal is neutral, and the target is a share of total compensation. An older file without the
  // plan-year totals falls back to the take-home basis.
  const comp = num(m.year?.comp_regular), auto = num(m.year?.auto_saved), neutral = num(m.year?.principal_neutral);
  const total = comp > 0;
  const goal = (num(plan.target) / 100) * (total ? comp : income);
  const budget = (total ? income + auto - neutral : income) - goal - usual;
  const rate = (v: number) => (total ? (v + auto - neutral) / comp : income > 0 ? v / income : 0);
  return { income, usual, budget, planned, left: budget - planned, rate_base: rate(income - usual), rate_plans: rate(income - usual - planned),
    auto: total ? auto : 0, neutral: total ? neutral : 0, goal, items, projects };
}

// ---- project plans: every active one counts, whatever its class ----
export const activePlans = (m: MoneyFile): ProjectPlan[] => (m.project_plans ?? []).filter((p) => p.status === "active");

/** The forecast row a project line falls in: -1 is the month in progress (late money out lands there); null is beyond the
    forecast, or late money in, which is no longer expected on a date. */
export function lineIndex(m: MoneyFile, x: ProjectLine): number | null {
  if (x.late) return x.in ? null : -1;
  const months = (m.forecast?.months ?? []).slice(0, 24), ym = x.date.slice(0, 7), i = months.findIndex((r) => r.month === ym);
  return i >= 0 ? i : ym < (months[0]?.month ?? "") ? -1 : null;
}

export type Case = "low" | "likely" | "high";
/** A plan with every payment still to make at its low or high figure (three-point estimates); money in is left as it is. */
export function atCase(p: ProjectPlan, c: Case): ProjectPlan {
  if (c === "likely") return p;
  return { ...p, lines: p.lines.map((x) => (x.in || x.remaining <= 0 ? x : { ...x, remaining: Math.max(0, x.remaining + (c === "low" ? (x.low ?? x.amount) : (x.high ?? x.amount)) - x.amount) })) };
}

/** Three insights a week: the next three each Monday (local time), coming round again when the list runs out. */
export function weekly<T>(items: T[], now: Date, n = 3): T[] {
  if (items.length <= n) return items;
  const day = Math.floor((now.getTime() - now.getTimezoneOffset() * 60_000) / 86_400_000);   // 1970-01-01 was a Thursday
  const start = (Math.floor((day + 3) / 7) * n) % items.length;
  return Array.from({ length: n }, (_, i) => items[(start + i) % items.length]);
}

/** Project plans added or changed in the last `hours`, newest first. */
export function recentPlansWithin(m: MoneyFile, now: Date, hours = 48): ProjectPlan[] {
  const since = now.getTime() - hours * 3_600_000;
  return (m.project_plans ?? []).filter((p) => Date.parse(p.updated_at) >= since).sort((a, b) => b.updated_at.localeCompare(a.updated_at));
}

export function simulate(m: MoneyFile, plan: PlanState, projects: ProjectPlan[] = activePlans(m)): SimRow[] {
  const months = (m.forecast?.months ?? []).slice(0, 24);
  const extra = budgetDelta(m, plan) / 12;
  // before the first forecast month: this month's own plans come out (the desk's cash already has what is still due this month)
  let cum = sum((plan.plans ?? []).filter((x) => x.on && isThisMonth(m, x)).map((x) => num(x.amt)));
  const out = months.map(() => 0), into = months.map(() => 0), kept = months.map(() => 0);   // kept: the part of `out` moved to own accounts
  let inSoFar = 0, keptSoFar = 0;
  for (const p of projects) for (const x of p.lines) {
    const i = x.remaining > 0 ? lineIndex(m, x) : null;
    if (i == null) continue;
    if (i >= 0) {
      (x.in ? into : out)[i] += x.remaining;
      if (!x.in && x.keep) kept[i] += x.remaining;
    } else if (x.in) inSoFar += x.remaining;
    else {
      cum += x.remaining;
      if (x.keep) keptSoFar += x.remaining;
    }
  }
  const rows: SimRow[] = months.map((r, k) => {
    const plans = sum((plan.plans ?? []).filter((x) => x.on && itemMonth(m, x) === r.month).map((x) => num(x.amt)));
    cum += plans + extra + out[k];
    inSoFar += into[k];
    keptSoFar += kept[k];
    return { month: r.month, cash: num(r.cash) - cum, net_worth: num(r.net_worth) - cum + keptSoFar, plans, extra_spend: extra, free: 0, projects: out[k], money_in: inSoFar };
  });
  // most that could leave cash in a month without any later month falling below the floor
  let low = Infinity;
  for (let i = rows.length - 1; i >= 0; i--) {
    low = Math.min(low, rows[i].cash);
    rows[i].free = Math.max(0, low - num(m.floor));
  }
  return rows;
}

// ---- cash forecast uncertainty ----
/** How far cash could fall short of the forecast in a bad stretch, from how much the last twelve months' monthly savings moved around
    (months with one-off pay left out). One standard deviation of a month's net flow, growing with the square root of the months out,
    at the 1-in-10 line (1.28 deviations). Rough on purpose: a band, not a prediction. Null when there are fewer than six steady months. */
export function cashBand(m: MoneyFile, cash: number[]): { sigma: number; low: number[] } | null {
  const lefts = (m.monthly ?? []).filter((r) => !r.lump).map((r) => num(r.left));
  if (lefts.length < 6) return null;
  const mean = sum(lefts) / lefts.length;
  const sigma = Math.sqrt(sum(lefts.map((x) => (x - mean) ** 2)) / (lefts.length - 1));
  return { sigma, low: cash.map((c, i) => c - 1.28 * sigma * Math.sqrt(i + 1)) };
}

// ---- allocation ----
/** The asset classes rolled up by the desk's `group` (US stocks, International, Emerging, Bonds, ...), biggest first, Other last.
    Empty when the file has no groups (an older file). */
export function allocGroups(m: MoneyFile): { name: string; value: number }[] {
  const by = new Map<string, number>();
  for (const c of m.allocation?.classes ?? []) if (c.group) by.set(c.group, (by.get(c.group) ?? 0) + num(c.value));
  return [...by.entries()].map(([name, value]) => ({ name, value })).sort((a, b) => (a.name === "Other" ? 1 : b.name === "Other" ? -1 : b.value - a.value));
}

export function allocationFlags(m: MoneyFile, plan: PlanState): AllocFlag[] {
  const classes = m.allocation?.classes ?? [];
  const tot = sum(classes.map((c) => num(c.value)));
  const { drift: pts, cash: cashPct } = assume(m, plan);
  const out: AllocFlag[] = [];
  if (tot > 0) for (const c of [...allocGroups(m), ...classes]) {
    const t = plan.mix_targets?.[c.name];
    if (t == null) continue;
    const d = (num(c.value) / tot) * 100 - num(t);
    if (Math.abs(d) >= pts) out.push({ id: `mix:${c.name}`, text: `${c.name}: ${Math.abs(d).toFixed(0)} points ${d > 0 ? "over" : "under"} target (${d > 0 ? "-" : "+"}${fmtK((Math.abs(d) / 100) * tot)})` });
  }
  for (const a of m.allocation?.accounts ?? []) {
    if (num(a.cash_pct) >= cashPct) out.push({ id: `cash:${a.id}`, text: `${a.label}: ${Math.round(num(a.cash_pct))}% is sitting in cash (${fmtK((num(a.cash_pct) / 100) * num(a.value))})` });
  }
  return out;
}

// ---- tax ----
export function taxRoom(m: MoneyFile) {
  const rows = (m.tax?.room ?? []).map((r) => ({ ...r, open: Math.max(0, num(r.limit) - num(r.planned)) }));
  return { rows, unused: sum(rows.map((r) => r.open)) };
}

/** Deferred-comp what-if on the next bonus in the plan year (else the first bonus ahead). */
export function deferral(m: MoneyFile, pct: number) {
  const arr = (m.income?.arrivals ?? []).filter((a) => a.kind === "Bonus");
  const label = String(m.year?.label ?? "");
  const bonus = arr.find((a) => label && a.month.startsWith(label)) ?? arr[0];
  const gross = num(bonus?.gross);
  const deferred = (gross * num(pct)) / 100;
  const mr = num(m.tax?.marginal_rate);
  const taxPostponed = deferred * (mr > 1 ? mr / 100 : mr);   // accepts 0.45 or 45
  return { bonus: gross, month: bonus?.month ?? "", deferred, taxPostponed, cashLower: deferred - taxPostponed };
}
