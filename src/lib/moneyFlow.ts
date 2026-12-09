// Pure helpers for the Income and outflows page (Wade 12-08): the last 12 months as income by source and outflows by kind, so every
// column and every row can be opened. Nothing here is a new figure: it re-cuts the desk's `monthly` rows and the spending lines' own
// 12-month series, and the pieces always add back to the desk's gross, taxes and spend.
import type { Arrival, Layer, MoneyFile } from "./moneyTypes.ts";

export interface FlowMonth {
  month: string;
  pay: number;      // regular pay (grossed up from take-home)
  extra: number;    // pay above a regular month: a bonus, LTIP, or a third paycheck
  ncpt: number; awt: number; gross: number; taxes: number;
  needs: number;    // spending that is not one of the ten lines
  up: number; rich: number; fun: number;   // the lines by layer: upgrades, enriching, fun
  spend: number; left: number; lump: boolean; paychecks: number;
}

export const median = (v: number[]) => { const s = [...v].sort((a, b) => a - b); const n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : 0; };
const r2 = (n: number) => Math.round(n * 100) / 100;

/** What a regular month of pay is: the median wage line of the months that were not one-offs. */
export function regularPay(m: MoneyFile): number {
  const rows = m.monthly ?? [];
  const reg = rows.filter((r) => !r.lump).map((r) => r.wages);
  return median(reg.length ? reg : rows.map((r) => r.wages));
}

/** The 12 months, oldest first, with pay split into regular and extra and spending split into needs and the three layers of the lines. */
export function flowMonths(m: MoneyFile): FlowMonth[] {
  const rows = m.monthly ?? [], regular = regularPay(m);
  const lines = m.spend?.lines ?? [];
  return rows.map((r, i) => {
    const layer: Record<Layer, number> = { need: 0, up: 0, rich: 0, fun: 0 };
    for (const l of lines) {
      const s = l.series ?? [];
      layer[l.layer] += s[s.length - rows.length + i] ?? 0;
    }
    const pay = r.lump ? Math.min(r.wages, regular) : r.wages;
    const lineSum = layer.up + layer.rich + layer.fun + layer.need;
    return { month: r.month, pay: r2(pay), extra: r2(r.wages - pay), ncpt: r.ncpt, awt: r.awt, gross: r.gross, taxes: r.taxes,
      needs: r2(Math.max(0, r.spend - lineSum)), up: r2(layer.up), rich: r2(layer.rich), fun: r2(layer.fun),
      spend: r.spend, left: r.left, lump: r.lump, paychecks: r.paychecks ?? 0 };
  });
}

export type Totals = Omit<FlowMonth, "month" | "lump" | "paychecks">;
/** The months at these indices added up. */
export function sumFlow(rows: FlowMonth[], idx: number[]): Totals {
  const t: Totals = { pay: 0, extra: 0, ncpt: 0, awt: 0, gross: 0, taxes: 0, needs: 0, up: 0, rich: 0, fun: 0, spend: 0, left: 0 };
  for (const i of idx) { const r = rows[i]; if (!r) continue; for (const k of Object.keys(t) as (keyof Totals)[]) t[k] += r[k]; }
  for (const k of Object.keys(t) as (keyof Totals)[]) t[k] = r2(t[k]);
  return t;
}

/** The indices a period covers: the newest n months, or a single month the user tapped. */
export const spanIdx = (rows: FlowMonth[], n: number, only?: string | null): number[] => {
  if (only) { const i = rows.findIndex((r) => r.month === only); return i >= 0 ? [i] : []; }
  const out: number[] = []; for (let i = Math.max(0, rows.length - n); i < rows.length; i++) out.push(i);
  return out;
};

export interface LineSum { key: string; name: string; layer: Layer; value: number }
/** Each spending line's total over the months at these indices (lines that spent nothing are left out), largest first. */
export function lineTotals(m: MoneyFile, rows: FlowMonth[], idx: number[]): LineSum[] {
  return (m.spend?.lines ?? []).map((l) => {
    const s = l.series ?? [];
    return { key: l.key, name: l.name, layer: l.layer, value: r2(idx.reduce((a, i) => a + (s[s.length - rows.length + i] ?? 0), 0)) };
  }).filter((x) => x.value > 0).sort((a, b) => b.value - a.value);
}

export interface OutlookRow { key: "pay" | "third" | "bonus" | "ltip" | "ncpt" | "awt"; label: string; value: number; note: string; arrivals?: Arrival[] }
/** The next twelve months of income before tax, from what the desk already knows: regular pay at today's rate, the third paychecks a
 *  biweekly payroll brings, the bonus and LTIP the forecast schedules, and NCPT and AWT at their 12-month totals. An estimate, said so. */
export function incomeOutlook(m: MoneyFile): { from: string; to: string; rows: OutlookRow[]; gross: number } {
  const dt = (m.data_through ?? "").slice(0, 7);
  const add = (ym: string, n: number) => { const y = Number(ym.slice(0, 4)), k = Number(ym.slice(5, 7)) - 1 + n; return `${y + Math.floor(k / 12)}-${String((k % 12) + 1).padStart(2, "0")}`; };
  const from = dt ? add(dt, 1) : "", to = from ? add(from, 11) : "";
  const hist = m.monthly ?? [], regular = regularPay(m);
  // A biweekly payroll has 26 paydays against the 24 a regular month pair counts: two extra paychecks a year, one regular month's pay between them
  const third = hist.some((r) => (r.paychecks ?? 0) >= 2) ? regular : 0;
  const arr = (kind: Arrival["kind"]) => (m.income?.arrivals ?? []).filter((a) => a.kind === kind && a.month >= from && a.month <= to);
  const sum = (a: Arrival[]) => a.reduce((s, x) => s + x.gross, 0);
  const all: OutlookRow[] = [    { key: "pay", label: "Regular pay", value: r2(regular * 12), note: "twelve months at today's regular month" },
    { key: "third", label: "Third paychecks", value: r2(third), note: "the two months a year with three paydays: 26 paychecks against 24" },
    { key: "bonus", label: "Bonus", value: r2(sum(arr("Bonus"))), note: "the year-end bonus the forecast schedules", arrivals: arr("Bonus") },
    { key: "ltip", label: "LTIP", value: r2(sum(arr("LTIP"))), note: "the March LTIP payment the forecast schedules", arrivals: arr("LTIP") },
    { key: "ncpt", label: "NCPT pay-out", value: r2(hist.reduce((s, r) => s + r.ncpt, 0)), note: "the last 12 months repeated" },
    { key: "awt", label: "AWT rental", value: r2(hist.reduce((s, r) => s + r.awt, 0)), note: "the last 12 months repeated" },
  ];
  const rows = all.filter((r) => r.value > 0);
  return { from, to, rows, gross: r2(rows.reduce((s, r) => s + r.value, 0)) };
}

/** The month with the largest payout when it dwarfs the rest (a year-end capital-gain distribution), or null. */
export function lumpyMonth(vals: { month: string; v: number }[]): { month: string; v: number } | null {
  if (vals.length < 4) return null;
  const top = vals.reduce((b, x) => (x.v > b.v ? x : b), vals[0]);
  const rest = median(vals.filter((x) => x !== top).map((x) => x.v));
  return top.v > 5 * Math.max(rest, 1) && top.v > 1000 ? top : null;
}
