// Pure figures for the Assets screen (12-20): the balance sheet in one go with its change over a year, what each asset earns against what each loan costs, performance
// of the investments, holdings three ways, and the projection read off the desk's 10-year forecast. No DOM. Every figure here ties to the lines the desk sent:
// a total is the sum of what is shown, a bridge always adds up to the change it explains, and a figure the desk could not compute is null, never zero.
import { yearEndLabel, yearEndNear } from "./moneyNetWorth.ts";
import type { BalanceLine, InvAccount, InvHolding, InvMove, NetWorthPath } from "./moneyTypes.ts";

export const OWED = "Pay owed to you";
export type Basis = "value" | "equity";

/** How the desk's groups sit on the screen. Pay owed to you is shown apart (it was not tracked a year ago, and the history is the accounts only). */
export const SHEET_GROUPS: { name: string; from: string[] }[] = [
  { name: "Property", from: ["Real estate"] },
  { name: "Retirement and HSA", from: ["401(k)s", "IRAs and kids' accounts", "HSA"] },
  { name: "Investments", from: ["Taxable and employer stock"] },
  { name: "Cash", from: ["Cash", "NCPT cash", "AWT cash"] },
  { name: "Other", from: ["Vehicles", "Other"] },
];
/** Income that stays inside these accounts: it is not cash you can spend. */
const LOCKED = new Set(["401(k)s", "IRAs and kids' accounts", "HSA"]);
const CASH_GROUPS = new Set(["Cash", "NCPT cash", "AWT cash"]);
export const isLocked = (l: BalanceLine) => LOCKED.has(l.group);

export interface Change { prior: number; change: number; pct: number | null }
/** A value against a year ago, or null when there is no reading from a year ago. */
export const changeOf = (value: number, prior: number | null | undefined): Change | null =>
  prior == null ? null : { prior, change: value - prior, pct: prior > 0 ? (value - prior) / prior : null };

export interface IndexedLine { l: BalanceLine; i: number }
export interface SheetGroup { name: string; lines: IndexedLine[]; value: number; change: number | null; pct: number | null; earns: number | null; missing: number }

const sum = <T,>(xs: T[], f: (x: T) => number) => xs.reduce((a, x) => a + f(x), 0);
const known = (xs: (number | null | undefined)[]) => xs.filter((x): x is number => x != null);

export const ownedLines = (lines: BalanceLine[]): IndexedLine[] => lines.map((l, i) => ({ l, i })).filter((x) => x.l.side === "asset" && x.l.group !== OWED);
export const debtLines = (lines: BalanceLine[]): IndexedLine[] => lines.map((l, i) => ({ l, i })).filter((x) => x.l.side === "debt");
export const owedLines = (lines: BalanceLine[]): IndexedLine[] => lines.map((l, i) => ({ l, i })).filter((x) => x.l.group === OWED);

/** The change of a set of lines over a year, counting only lines that have a reading from a year ago (`missing` says how many do not). A debt falling is a positive change in what you have. */
export function totalChange(xs: IndexedLine[]): { change: number | null; pct: number | null; missing: number; prior: number | null } {
  const have = xs.filter((x) => x.l.prior != null);
  if (!have.length) return { change: null, pct: null, missing: xs.length, prior: null };
  const prior = sum(have, (x) => x.l.prior as number);
  const change = sum(have, (x) => x.l.value - (x.l.prior as number));
  return { change, pct: prior > 0 ? change / prior : null, missing: xs.length - have.length, prior };
}

export function sheetGroups(lines: BalanceLine[]): SheetGroup[] {
  const owned = ownedLines(lines);
  return SHEET_GROUPS.map((g) => {
    const xs = owned.filter((x) => g.from.includes(x.l.group));
    const t = totalChange(xs);
    const earns = known(xs.map((x) => x.l.earns));
    return { name: g.name, lines: xs, value: sum(xs, (x) => x.l.value), change: t.change, pct: t.pct, earns: earns.length ? sum(earns, (v) => v) : null, missing: t.missing };
  }).filter((g) => g.lines.length);
}

/** What the lines with no reading from a year ago hold now. */
const firstRead = (xs: IndexedLine[]) => sum(xs.filter((x) => x.l.prior == null), (x) => x.l.value);

export interface Totals { owns: number; owed: number; nw: number; owedToYou: number; change: number | null; pct: number | null; ownsChange: number | null; owedChange: number | null; missing: number }
/** `desk` is the desk's own 12-month change (net_worth.change_12m), the figure Home shows. With it, an account that has no reading from a year
 *  ago counts from nothing, as the desk counts it; without it, such an account is left out of the change. */
export function totals(lines: BalanceLine[], desk?: number | null): Totals {
  const own = ownedLines(lines), debt = debtLines(lines);
  const side = (xs: IndexedLine[]) => { const t = totalChange(xs); return desk == null || !t.missing ? t : { ...t, change: (t.change ?? 0) + firstRead(xs) }; };
  const a = side(own), d = side(debt);
  const owns = sum(own, (x) => x.l.value), owed = sum(debt, (x) => x.l.value);
  const change = desk ?? (a.change == null && d.change == null ? null : (a.change ?? 0) - (d.change ?? 0));
  const prior = desk != null ? owns - owed - desk : a.prior == null && d.prior == null ? null : (a.prior ?? 0) - (d.prior ?? 0);
  return { owns, owed, nw: owns - owed, owedToYou: sum(owedLines(lines), (x) => x.l.value), change, pct: change != null && prior != null && prior > 0 ? change / prior : null,
    ownsChange: a.change, owedChange: d.change, missing: a.missing + d.missing };
}

export interface Yield { cash: number | null; base: number; pct: number | null }
/** What a line earns over what it is worth. On equity, a home or rental's earnings are taken after its loan's interest and measured on its value less the loan. */
export function yieldOf(l: BalanceLine, lines: BalanceLine[], basis: Basis): Yield {
  if (l.earns == null) return { cash: null, base: l.value, pct: null };
  const d = basis === "equity" && l.loan ? lines.find((x) => x.line === l.loan && x.side === "debt") : undefined;
  const base = d ? l.value - d.value : l.value;
  if (d && d.earns == null) return { cash: null, base, pct: null };   // the loan's interest is not known: not zero
  const cash = d ? l.earns - (d.earns ?? 0) : l.earns;
  return { cash, base, pct: base > 0 ? cash / base : null };
}

/** The whole balance sheet's yield: on value it is what the assets paid over what they are worth; on equity it is what they paid less the loans' interest, over net worth. */
export function totalYield(lines: BalanceLine[], basis: Basis): { pct: number | null; cash: number } {
  const e = earnsVsCosts(lines), t = totals(lines);
  if (basis === "equity") return { pct: t.nw > 0 ? e.gap / t.nw : null, cash: e.gap };
  return { pct: t.owns > 0 ? e.paid / t.owns : null, cash: e.paid };
}

export interface Earns { paid: number; usable: number; interest: number; gap: number; unknown: number }
/** Cash the assets paid in 12 months against the interest the loans charge over the next 12. `usable` leaves out income that stays inside retirement, HSA and kids' accounts. */
export function earnsVsCosts(lines: BalanceLine[]): Earns {
  const own = ownedLines(lines), debt = debtLines(lines);
  const paid = sum(own, (x) => x.l.earns ?? 0), interest = sum(debt, (x) => x.l.earns ?? 0);
  return { paid, usable: sum(own.filter((x) => !isLocked(x.l)), (x) => x.l.earns ?? 0), interest, gap: paid - interest, unknown: own.filter((x) => x.l.earns == null).length };
}

export interface BridgeItem { key: string; label: string; amt: number; go: string }
const SMALL = 0.5;
/** What moved net worth over the year. The pieces always add up to the change: money added and market gain come from the investment accounts that could be split, the
 *  rest from each kind of line, and whatever is left over is "Everything else". With the desk's own change (`desk`), accounts that have no
 *  reading from a year ago are a piece of their own: money moved into a new account came out of another line. */
export function bridge(lines: BalanceLine[], accts: InvAccount[] = [], desk?: number | null): { items: BridgeItem[]; change: number } {
  const acc: Record<string, number> = {};
  const add = (k: string, v: number) => { acc[k] = (acc[k] ?? 0) + v; };
  let change = 0;
  for (const { l } of [...ownedLines(lines), ...debtLines(lines)]) {
    if (l.prior == null) continue;
    const d = l.value - l.prior, signed = l.side === "debt" ? -d : d;
    change += signed;
    const a = l.inv != null ? accts[l.inv] : undefined;
    if (a && l.side === "asset") {
      if (a.added != null && a.market != null) { add("added", a.added); add("market", a.market); add("else", d - a.added - a.market); } else add("unsplit", d);
    } else if (l.group === "Real estate") add("homes", d);
    else if (CASH_GROUPS.has(l.group)) add("cash", d);
    else if (l.group === "Vehicles") add("cars", d);
    else if (l.group === "Mortgages") add("loans", signed);
    else if (l.group === "Credit cards") add("cards", signed);
    else add("else", signed);
  }
  if (desk != null) {
    const fresh = firstRead(ownedLines(lines)) - firstRead(debtLines(lines));
    add("new", fresh); add("else", desk - change - fresh);
    change = desk;
  }
  const rows: [string, string, string][] = [["added", "Added to investments", "contrib"], ["market", "Investment market gains", "market"], ["unsplit", "Investment accounts not split", "unsplit"],
    ["homes", "Home and rental values", "group:Property"], ["cash", "Cash", "group:Cash"], ["loans", "Mortgages paid down", "owed"], ["cards", "Credit cards", "owed"],
    ["cars", "Vehicles", "group:Other"], ["new", "Accounts first read this year", "nw"], ["else", "Everything else", "nw"]];
  return { items: rows.map(([key, label, go]) => ({ key, label, amt: acc[key] ?? 0, go })).filter((x) => Math.abs(x.amt) >= SMALL), change };
}

export interface Rate { key: string; name: string; rate: number; cost: boolean; go: string }
/** Every rate side by side: what each loan costs and what each kind of asset earns, largest first. After tax: earnings that are taxed lose the marginal rate, and loan interest is
 *  treated as deductible (it is only up to the limits, so that column flatters the loans). Income inside retirement, HSA and kids' accounts is not taxed this year. */
export function rateLadder(lines: BalanceLine[], marginal: number, afterTax: boolean): Rate[] {
  const out: Rate[] = [];
  const keep = (x: number) => (afterTax ? x * (1 - marginal) : x);
  for (const { l, i } of debtLines(lines)) if (l.rate != null && l.rate > 0) out.push({ key: `d${i}`, name: l.line, rate: keep(l.rate), cost: true, go: `line:${i}` });
  const card = debtLines(lines).find((x) => x.l.group === "Credit cards");
  if (card) out.push({ key: `d${card.i}`, name: card.l.line, rate: 0, cost: true, go: `line:${card.i}` });
  for (const { l, i } of ownedLines(lines)) {
    if (l.earns == null || l.earns <= 0 || l.value <= 0) continue;
    const tax = !isLocked(l);
    out.push({ key: `a${i}`, name: l.rent ? `${l.line}, on value` : l.line, rate: (afterTax && tax ? 1 - marginal : 1) * (l.earns / l.value), cost: false, go: `line:${i}` });
  }
  return out.sort((a, b) => b.rate - a.rate);
}

/** What $10,000 does in a year: pays down each mortgage (the rate it costs), sits in the savings that pay interest, or buys into the brokerage (its dividend yield). */
export function spareTen(lines: BalanceLine[], marginal: number, afterTax: boolean, amount = 10000): { label: string; value: number; note: string; go: string }[] {
  const t = afterTax ? 1 - marginal : 1;
  const rows: { label: string; value: number; note: string; go: string }[] = [];
  for (const { l, i } of debtLines(lines)) if (l.rate != null && l.rate > 0) rows.push({ label: `Pay down the ${l.line.toLowerCase()}`, value: amount * l.rate * t, note: "a sure saving; it cannot be taken back out", go: `line:${i}` });
  const sav = ownedLines(lines).filter((x) => CASH_GROUPS.has(x.l.group) && (x.l.earns ?? 0) > 0 && x.l.value > 0).sort((a, b) => (b.l.earns! / b.l.value) - (a.l.earns! / a.l.value))[0];
  if (sav) rows.push({ label: "Leave it in savings", value: amount * (sav.l.earns! / sav.l.value) * t, note: "available any day", go: `line:${sav.i}` });
  const brk = ownedLines(lines).filter((x) => x.l.group === "Taxable and employer stock" && x.l.inv != null && (x.l.earns ?? 0) > 0).sort((a, b) => b.l.value - a.l.value)[0];
  if (brk) rows.push({ label: "Invest it", value: amount * (brk.l.earns! / brk.l.value) * t, note: "dividends only; the value can rise or fall", go: `line:${brk.i}` });
  return rows;
}

/** Share of value and of cash paid, by group. */
export function shares(groups: SheetGroup[]): { name: string; value: number; cash: number }[] {
  const v = sum(groups, (g) => g.value), c = sum(groups, (g) => g.earns ?? 0);
  return groups.map((g) => ({ name: g.name, value: v > 0 ? g.value / v : 0, cash: c > 0 ? (g.earns ?? 0) / c : 0 }));
}

// ---- investments ----

export interface Perf { start: number; now: number; added: number; market: number; ret: number | null; counted: number; skipped: number }
/** Performance over the year of the accounts whose change could be split into money added and market gain (the rest are counted in `skipped`). Return is the gain over what it started from. */
export function perf(accts: InvAccount[]): Perf {
  const ok = accts.filter((a) => a.added != null && a.market != null && a.prior != null);
  const market = sum(ok, (a) => a.market as number), now = sum(ok, (a) => a.value), added = sum(ok, (a) => a.added as number);
  return { start: sum(ok, (a) => a.prior as number), now, added, market, ret: now - market > 0 ? market / (now - market) : null, counted: ok.length, skipped: accts.length - ok.length };
}

/** Value against start plus money added, month by month, for the accounts that could be split. Null when there is no history to draw. */
export function perfSeries(accts: InvAccount[]): { value: number[]; put: number[] } | null {
  const ok = accts.filter((a) => a.added != null && a.market != null && a.prior != null);   // the same accounts perf() counts, so the chart ends on its "Now"
  if (!ok.length || ok.some((a) => !(a.series && a.series.length === 13 && a.series.every((v) => v != null) && a.by_month?.length === 12))) return null;
  const value = Array.from({ length: 13 }, (_, i) => sum(ok, (a) => a.series![i] as number));
  const start = value[0];
  const put = Array.from({ length: 13 }, (_, i) => start + sum(ok, (a) => sum(a.by_month!.slice(0, i), (v) => v)));
  return { value, put };
}

export const acctName = (a: { kind: string; n: number; of: number; title?: string }) => a.title || `${a.kind === "UTMA" ? "UTMA (custodial)" : a.kind}${a.of > 1 ? ` ${a.n}` : ""}`;

/** How each figure is arrived at, in the order to check them: the ones that rest on a person or an assumption first. */
export const METHODS: [string, string, string][] = [
  ["typed", "Read by hand, then grown", "A value someone looked up, moved forward at an assumed rate."],
  ["rule", "Worked out by a rule", "A depreciation or loan schedule. No outside reading."],
  ["pay", "Pay not yet received", "Estimates of what is earned or granted, after estimated tax."],
  ["tracked", "Tracked by the desk", "No bank feed: units held times the daily public price."],
  ["feed", "Read from the institution", "Pulled by Tiller each day."],
];

export interface HoldingRow { key: string; name: string; cls: string; value: number; gain: number | null; gainBase: number; since: string; cost: number | null; costValue: number; earns: number | null; earnsBase: number;
  fee: number | null; where: { inv: number; value: number }[] }
/** Holdings across every account, one row per fund (by symbol, else name). Gain, cost basis and yield are summed over the holdings that have them. */
export function holdingRows(accts: InvAccount[]): HoldingRow[] {
  const by = new Map<string, HoldingRow>();
  accts.forEach((a, inv) => (a.holdings ?? []).forEach((h: InvHolding) => {
    const key = h.sym || h.fund;
    const r = by.get(key) ?? { key, name: h.fund, cls: h.cls, value: 0, gain: null, gainBase: 0, since: "", cost: null, costValue: 0, earns: null, earnsBase: 0, fee: null, where: [] };
    r.value += h.value;
    if (h.gain != null) { r.gain = (r.gain ?? 0) + h.gain; r.gainBase += h.base ?? 0; if (!r.since || h.since < r.since) r.since = h.since; }
    if (h.cost != null) { r.cost = (r.cost ?? 0) + h.cost; r.costValue += h.value; }
    if (h.earns != null) { r.earns = (r.earns ?? 0) + h.earns; r.earnsBase += h.value; }
    if (h.er != null) r.fee = (r.fee ?? 0) + (h.value * h.er) / 100;
    r.where.push({ inv, value: h.value });
    by.set(key, r);
  }));
  return [...by.values()].sort((a, b) => b.value - a.value);
}

export interface TypeRow { name: string; value: number; gain: number | null; earns: number | null; earnsBase: number; holdings: HoldingRow[] }
export function typeRows(rows: HoldingRow[]): TypeRow[] {
  const by = new Map<string, TypeRow>();
  for (const r of rows) {
    const name = r.cls || "Unclassified";
    const t = by.get(name) ?? { name, value: 0, gain: null, earns: null, earnsBase: 0, holdings: [] };
    t.value += r.value;
    if (r.gain != null) t.gain = (t.gain ?? 0) + r.gain;
    if (r.earns != null) { t.earns = (t.earns ?? 0) + r.earns; t.earnsBase += r.earnsBase; }
    t.holdings.push(r);
    by.set(name, t);
  }
  return [...by.values()].sort((a, b) => b.value - a.value);
}

/** A holding's price gain over its value at the start of the period (`base`, from the desk), or null when the desk did not send one. */
export const gainOn = (gain: number | null, base: number) => (gain != null && base > 0 ? gain / base : null);
/** Gain over what it started from (value less gain): right for an account (start plus money added), not for a holding that was bought into. */
export const gainPct = (gain: number | null, value: number) => (gain != null && value - gain > 0 ? gain / (value - gain) : null);
/** True when a holding's gain covers less than a year (its history starts part way through), so it should read "since Feb". */
export const shortHistory = (since: string, priorMonth?: string) => !!since && !!priorMonth && since.slice(0, 7) > priorMonth;

/** Idle cash inside investment accounts, by account, largest first. */
export function idleCash(accts: InvAccount[]): { inv: number; amt: number; pct: number }[] {
  return accts.map((a, inv) => ({ inv, amt: (a.value * a.cash_pct) / 100, pct: a.cash_pct })).filter((x) => x.pct >= 1 && x.amt >= 1).sort((a, b) => b.amt - a.amt);
}

export const moveList = (moves: { d90: InvMove[]; m12: InvMove[] } | undefined, span: "90" | "365"): InvMove[] => (moves ? (span === "90" ? moves.d90 : moves.m12) : []);

// ---- projection ----

export const MILESTONES = [250e3, 500e3, 750e3, 1e6, 1.5e6, 2e6, 2.5e6, 3e6, 4e6, 5e6, 7.5e6, 10e6, 15e6, 20e6];
/** The next few round numbers above today that net worth reaches inside the forecast, with the month it first does. */
export function milestones(nw: number[], months: string[], nowNw: number, count = 3): { at: number; month: string }[] {
  const out: { at: number; month: string }[] = [];
  for (const t of MILESTONES) {
    if (t <= nowNw) continue;
    const i = nw.findIndex((v) => v >= t);
    if (i >= 0) out.push({ at: t, month: months[i] });
    if (out.length >= count) break;
  }
  return out;
}

export interface ProjCol { label: string; idx: number | null; years: number }
/** Today, then the Decembers one, five and ten years out (as many as the forecast reaches). */
export function projCols(path: NetWorthPath): ProjCol[] {
  const cols: ProjCol[] = [{ label: "Now", idx: null, years: 0 }];
  for (const y of [1, 2, 5, 10]) {
    const idx = yearEndNear(path.months, y);
    if (idx != null) cols.push({ label: yearEndLabel(path.months[idx]), idx, years: y });
  }
  return cols;
}

/** The base case's balance sheet groups mapped to the screen's groups, at forecast month `idx`. */
export function projGroups(path: NetWorthPath, idx: number): { name: string; value: number }[] {
  return SHEET_GROUPS.map((g) => ({ name: g.name, value: sum(g.from, (k) => path.base_groups[k]?.[idx] ?? 0) }));
}
export const projDebt = (path: NetWorthPath, idx: number, group: string) => path.base_groups[group]?.[idx] ?? 0;

/** The "fixed until" month in a mortgage's notes ("It is fixed to about Mar 2032"), for the reset reminder. */
export function resetMonth(l: BalanceLine): string | null {
  const m = l.detail?.map((d) => /fixed to about (\w{3} \d{4})/.exec(d)).find(Boolean);
  return m ? m[1] : null;
}

export const monthLabel = (ym: string | undefined) => {
  if (!ym) return "";
  const [y, m] = ym.split("-");
  return `${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][Number(m) - 1] ?? m} ${y}`;
};

/** "closes Apr 15, 2027" for a room row's `due` date (YYYY-MM-DD); "" when the file has none. */
export const closesLabel = (due: string | undefined): string => {
  const p = due ? /^(\d{4})-(\d\d)-(\d\d)/.exec(due) : null;
  return p ? `closes ${monthLabel(`${p[1]}-${p[2]}`).slice(0, 3)} ${Number(p[3])}, ${p[1]}` : "";
};
