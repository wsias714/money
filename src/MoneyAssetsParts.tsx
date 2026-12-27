/* Small pieces the Assets screen shares: signed figures, a change cell, a row that opens a page, a switch, a line chart and a share bar. No inline styles (CSP). */
import { catClass } from "./lib/catColor.ts";
import type { ReactNode } from "react";
import { axisMoney, fmtFull, fmtK, niceTicks } from "./lib/moneyFormat.ts";

export { fmtFull, fmtK };
/** Percent with one decimal ("4.7%"), a dash when the desk could not work it out. */
export const pc = (r: number | null | undefined, d = 1) => (r == null || !Number.isFinite(r) ? "–" : `${(r * 100).toFixed(d).replace(/\.0$/, "")}%`);
export const spc = (r: number | null | undefined, d = 1) => (r == null || !Number.isFinite(r) ? "" : `${r > 0 ? "+" : r < 0 ? "−" : ""}${Math.abs(r * 100).toFixed(d)}%`);
/** +$1.2k / −$300; a dash for a figure that is not there. */
export const sk = (n: number | null | undefined) => (n == null ? "–" : `${Math.round(n) > 0 ? "+" : Math.round(n) < 0 ? "−" : ""}${fmtK(Math.abs(n))}`);
export const sf = (n: number | null | undefined) => (n == null ? "–" : `${Math.round(n) > 0 ? "+" : Math.round(n) < 0 ? "−" : ""}${fmtFull(Math.abs(n))}`);
/** Green for a rise in what you own and a fall in what you owe, red for the opposite. */
export const tone = (d: number | null | undefined, debt = false) => (d == null || Math.round(d) === 0 ? "" : (debt ? d < 0 : d > 0) ? "as-up" : "as-down");

/** A change cell: the amount, and its percent underneath. */
export function Chg({ d, pct, debt = false, est = false }: { d: number | null; pct?: number | null; debt?: boolean; est?: boolean }) {
  if (d == null) return <span className="meta">–<small>no reading a year ago</small></span>;
  return <span><span className={tone(d, debt)}>{sk(d)}</span><small>{spc(pct)}{est ? " est." : ""}</small></span>;
}

/** A line that opens a page when tapped (a button), or plain when there is nowhere to go. */
export function Row({ title, sub, value, valueSub, valueTone, onClick, label }: { title: ReactNode; sub?: ReactNode; value?: ReactNode; valueSub?: ReactNode; valueTone?: string; onClick?: () => void; label?: string }) {
  const body = <>
    <span>{title}{sub ? <small>{sub}</small> : null}</span>
    <span className={valueTone}>{value}{onClick && value != null ? " ›" : ""}{valueSub ? <small>{valueSub}</small> : null}</span>
  </>;
  return onClick ? <button className="as-row" onClick={onClick} aria-label={label}>{body}</button> : <div className="as-row">{body}</div>;
}

export function Seg<T extends string>({ value, options, onPick, label }: { value: T; options: [T, string][]; onPick: (v: T) => void; label: string }) {
  return <div className="mo-seg" role="group" aria-label={label}>{options.map(([v, l]) => <button key={v} aria-pressed={value === v} onClick={() => onPick(v)}>{l}</button>)}</div>;
}

export interface Series { vals: (number | null)[]; cls?: "" | "b" | "c" | "h" }
/** A line chart of one or more series that share an x axis (the index), with a money scale. Nulls leave a gap. The last series carries the end dot; `mark` draws a line at an index (today). */
export function LineChart({ series, first, last, aria, mark }: { series: Series[]; first: string; last: string; aria: string; mark?: number }) {
  const n = Math.max(...series.map((s) => s.vals.length));
  const all = series.flatMap((s) => s.vals.filter((v): v is number => v != null));
  if (n < 2 || !all.length) return <div className="meta as-pad">No history to draw yet.</div>;
  const ticks = niceTicks(Math.min(...all), Math.max(...all)), lo = ticks[0], span = ticks[ticks.length - 1] - lo || 1;
  const x = (i: number) => 44 + (i * 270) / (n - 1), y = (v: number) => 108 - ((v - lo) / span) * 98;
  const main = series[series.length - 1].vals;
  let end = main.length - 1;
  while (end > 0 && main[end] == null) end--;
  const mv = main[end] as number;
  const pts = (s: Series) => s.vals.map((v, i) => (v == null ? null : `${x(i).toFixed(1)},${y(v).toFixed(1)}`)).filter(Boolean).join(" ");
  return <svg className="as-chart" viewBox="0 0 320 132" role="img" aria-label={aria}>
    {ticks.map((t) => <g key={t}><line x1="44" x2="314" y1={y(t)} y2={y(t)} /><text x="39" y={y(t) + 3.5} textAnchor="end">{axisMoney(t, ticks[1] - ticks[0])}</text></g>)}
    {mark != null && <line className="mark" x1={x(mark)} x2={x(mark)} y1="6" y2="108" />}
    {series.map((s, i) => <polyline key={i} className={s.cls ?? ""} points={pts(s)} />)}
    <circle cx={x(end)} cy={y(mv)} r="3.5" />
    <text x="44" y="128">{first}</text><text x="314" y="128" textAnchor="end">{last}</text>
  </svg>;
}

/** A small sparkline for the hero (white on navy). */
export function Spark({ vals, aria }: { vals: number[]; aria: string }) {
  if (vals.length < 2) return null;
  const lo = Math.min(...vals), hi = Math.max(...vals), span = hi - lo || 1;
  const d = vals.map((v, i) => `${i ? "L" : "M"}${((i / (vals.length - 1)) * 100).toFixed(1)} ${(42 - ((v - lo) / span) * 38).toFixed(1)}`).join(" ");
  return <svg viewBox="0 0 100 46" preserveAspectRatio="none" role="img" aria-label={aria}><path d={d} /></svg>;
}

/** A stacked share bar, one slice per entry (shares add to 1). */
export function ShareBar({ shares, names, aria }: { shares: number[]; names: string[]; aria: string }) {
  let at = 0;
  return <svg className="as-share" viewBox="0 0 100 10" preserveAspectRatio="none" role="img" aria-label={aria}>
    {shares.map((s, i) => { const x = at; at += s * 100; return s > 0 ? <rect key={i} className={catClass(names[i] ?? "Other")} x={x} y="0" width={s * 100} height="10" /> : null; })}
  </svg>;
}

/** Columns for a short list of amounts by month. The height classes (data-h 0 to 100) are in theme.css. */
export function MonthBars({ vals, labels, kind = "" }: { vals: number[]; labels: string[]; kind?: "" | "cost" | "add" }) {
  const max = Math.max(...vals.map((v) => Math.abs(v)), 1);
  return <>
    <div className={`mo-bars as-bars ${kind}`} role="img" aria-label={labels.map((l, i) => `${l} ${fmtFull(vals[i] ?? 0)}`).join(", ")}>
      {vals.map((v, i) => <i key={i} data-h={Math.round((Math.abs(v) / max) * 100)} />)}
    </div>
    <div className="as-barlab">{labels.map((l, i) => <span key={i}>{l}</span>)}</div>
  </>;
}

export const MONTH_ABBR = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];
/** The twelve months after `prior` (YYYY-MM), as one-letter labels. */
export function monthsAfter(prior: string | undefined): string[] {
  if (!prior) return MONTH_ABBR;
  const m = Number(prior.slice(5, 7));
  return Array.from({ length: 12 }, (_, i) => MONTH_ABBR[(m + i) % 12]);
}
