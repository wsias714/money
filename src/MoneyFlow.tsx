/* Income and outflows (Wade 12-08): where the money came from and where it went, month by month, every piece openable.
   Income by source (regular pay, extra pay, NCPT, AWT); outflows as taxes, needs, the three layers of choices (upgrades, enriching,
   fun) and what was kept. All of it re-cuts the desk's own monthly rows and spending lines (lib/moneyFlow.ts): nothing here is a new figure. */
import { useState } from "react";
import "./MoneyFlow.css";
import type { MoneyFile, MonthRow } from "./lib/moneyTypes.ts";
import type { Go } from "./Chrome.tsx";
import { Sheet } from "./Chrome.tsx";
import { fmtFull, fmtK } from "./lib/moneyFormat.ts";
import { monthLabel } from "./lib/moneyEngine.ts";
import { monthName } from "./lib/moneyCharges.ts";
import { Bar } from "./MoneyOverview.tsx";
import { flowMonths, incomeOutlook, lineTotals, spanIdx, sumFlow } from "./lib/moneyFlow.ts";
import type { FlowMonth, OutlookRow } from "./lib/moneyFlow.ts";

const INCOME: [keyof FlowMonth, string, string][] = [["pay", "Regular pay", "fl-pay"], ["extra", "Extra pay", "fl-extra"], ["ncpt", "NCPT pay-out", "fl-ncpt"], ["awt", "AWT rental", "fl-awt"]];
const OUT: [string, string, string][] = [["taxes", "Taxes", "fl-tax"], ["needs", "Needs", "fl-needs"], ["up", "Upgrades", "fl-up"], ["rich", "Enriching", "fl-rich"], ["fun", "Fun", "fl-fun"], ["kept", "Kept", "fl-kept"]];
const LAYERS: [("up" | "rich" | "fun"), string, string][] = [["up", "Upgrades", "improving the home and saving time or effort"], ["rich", "Enriching", "travel, health, learning and giving"], ["fun", "Fun", "eating out, clothing, entertainment, gadgets"]];

function Seg<T extends string | number>({ label, value, set, opts }: { label: string; value: T; set: (v: T) => void; opts: [T, string][] }) {
  return <div className="mo-seg" role="group" aria-label={label}>{opts.map(([v, t]) => <button key={String(v)} aria-pressed={value === v} onClick={() => set(v)}>{t}</button>)}</div>;
}

/** Twelve months, each as two stacked columns side by side: income by source (left), outflows by kind (right). A tap on a month picks it. */
export function FlowChart({ rows, sel, onPick }: { rows: FlowMonth[]; sel?: string | null; onPick: (month: string) => void }) {
  const W = 340, H = 168, L = 34, R = 336, T = 8, B = 142;
  const outTop = (r: FlowMonth) => r.taxes + r.spend + Math.max(0, r.left);
  const top = Math.max(1, ...rows.map((r) => Math.max(r.gross, outTop(r)))) * 1.04;
  const y = (v: number) => B - ((B - T) * v) / top;
  const step = (R - L) / Math.max(1, rows.length), bw = Math.min(11, step / 2 - 1.5);
  const stack = (x: number, parts: [number, string][]) => { let acc = 0; return parts.filter(([v]) => v > 0).map(([v, cls]) => { const r = <rect key={cls} className={cls} x={x} y={y(acc + v)} width={bw} height={Math.max(0.8, y(acc) - y(acc + v) - 0.6)} />; acc += v; return r; }); };
  const grid = [0, top / 2, top];
  return <svg className="fl-chart" viewBox={`0 0 ${W} ${H}`} role="group" aria-label="Income and outflows by month. Each month has an income column and an outflow column. Tap a month for its detail.">
    {grid.map((v) => <g key={v}><line className="grid" x1={L} x2={R} y1={y(v)} y2={y(v)} /><text x={L - 5} y={y(v) + 3} textAnchor="end">{fmtK(v)}</text></g>)}
    {rows.map((r, i) => {
      const x0 = L + i * step + (step - 2 * bw - 1.5) / 2;
      const on = sel === r.month;
      return <g key={r.month} className={`fl-col${on ? " on" : ""}${sel && !on ? " dim" : ""}`} role="button" tabIndex={0} aria-pressed={on}
        aria-label={`${monthName(r.month)}: income ${fmtFull(r.gross)}, taxes ${fmtFull(r.taxes)}, spent ${fmtFull(r.spend)}, kept ${fmtFull(r.left)}. Show it`}
        onClick={() => onPick(r.month)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onPick(r.month); } }}>
        <rect className="hit" x={L + i * step} y={T} width={step} height={B - T + 22} />
        {on && <rect className="selbg" x={L + i * step + 0.5} y={T} width={step - 1} height={B - T} />}
        {stack(x0, INCOME.map(([k, , cls]) => [r[k] as number, cls] as [number, string]))}
        {stack(x0 + bw + 1.5, OUT.map(([k, , cls]) => [k === "kept" ? Math.max(0, r.left) : (r[k as keyof FlowMonth] as number), cls] as [number, string]))}
        <text className="mon" x={L + i * step + step / 2} y={B + 14} textAnchor="middle">{monthLabel(r.month).slice(0, 1)}</text>
      </g>;
    })}
    <line className="axis" x1={L} x2={R} y1={B} y2={B} />
  </svg>;
}

/** One month of one income source, list by month: the way into the month's own detail. */
function SourceSheet({ what, rows, idx, onClose, openMonth, months }: { what: "pay" | "extra" | "ncpt" | "awt"; rows: FlowMonth[]; idx: number[]; onClose: () => void; openMonth: (month: string) => void; months: MonthRow[] }) {
  const title = INCOME.find(([k]) => k === what)![1];
  const vals = idx.map((i) => rows[i]);
  const total = vals.reduce((s, r) => s + (r[what] as number), 0);
  const max = Math.max(1, ...vals.map((r) => r[what] as number));
  const notes: Record<typeof what, string> = {
    pay: "Take-home pay grossed up to before-tax pay with the year's own withholding ratio, at a regular month's level. A third paycheck or a bonus is shown under Extra pay.",
    extra: "Pay above a regular month: the year-end bonus, the March LTIP, and the two months a year with three paydays. It is real pay and counts in the year; the typical-month averages leave it out.",
    ncpt: "What the practice pays the household (wages plus the employer 401(k)), exactly as the NCPT accounting app publishes it. Totals only: the transactions stay in that app.",
    awt: "The rental's net to the household as the AWT books define it: rent less costs, mortgage interest only, property tax spread over the year, capital items depreciated.",
  };
  return <Sheet title={title} onClose={onClose}>
    <div className="card flush">{vals.map((r) => <button key={r.month} className="mo-row tap" onClick={() => { onClose(); openMonth(r.month); }} aria-label={`${monthName(r.month)}: ${fmtFull(r[what] as number)}. Open the month`}>
      <span className="mo-split"><span className="t">{monthLabel(r.month)}{what === "pay" && r.paychecks >= 3 && <span className="chip warn">3 paychecks</span>}{what === "extra" && (r.extra as number) > 0 && <span className="chip warn">{r.paychecks >= 3 && r.extra < r.pay ? "3rd paycheck" : "one-off"}</span>}</span><span className="mo-num">{fmtFull(r[what] as number)}</span></span>
      <Bar value={r[what] as number} max={max} label={`${monthName(r.month)} ${fmtFull(r[what] as number)}`} />
    </button>)}
      <div className="mo-row"><span className="t">Total<span className="meta"> {vals.length} {vals.length === 1 ? "month" : "months"}</span></span><b className="mo-num">{fmtFull(total)}</b></div></div>
    <p className="note">{notes[what]}</p>
    {months.length === 0 && null}
  </Sheet>;
}

function OutlookSheet({ row, onClose }: { row: OutlookRow; onClose: () => void }) {
  return <Sheet title={row.label} onClose={onClose}>
    <div className="card flush">
      <div className="mo-row"><span className="t">{row.label}<span className="meta"> before tax</span></span><b className="mo-num">{fmtFull(row.value)}</b></div>
      {(row.arrivals ?? []).map((a) => <div className="mo-row" key={a.month}><span className="t">{monthName(a.month)}<span className="meta"> after tax</span></span><span className="mo-num">{fmtFull(a.net)}</span></div>)}
    </div>
    <p className="note">{row.note[0].toUpperCase() + row.note.slice(1)}. {row.arrivals?.length ? "These come from the forecast's drivers (Admin on the desk) and move with the company's performance." : "Nothing here is a promise; it is today's rate carried forward."}</p>
  </Sheet>;
}

type Props = { m: MoneyFile; month?: string; openCat: (name: string, month?: string) => void; openMonth: (month: string) => void; openInvest: () => void; go?: (g: Go) => void };

/** The page: a period, the chart, income by source, outflows by kind with needs against choices, and the next twelve months of income. */
export function FlowPage({ m, month, openCat, openMonth, openInvest, go }: Props) {
  const rows = flowMonths(m);
  const [n, setN] = useState<3 | 6 | 12>(12);
  const [only, setOnly] = useState<string | null>(month ?? null);
  const [unit, setUnit] = useState<"total" | "avg">("total");
  const [src, setSrc] = useState<null | "pay" | "extra" | "ncpt" | "awt">(null);
  const [look, setLook] = useState<OutlookRow | null>(null);
  if (!rows.length) return <div className="empty">Monthly figures arrive with the next update from the desk.</div>;
  const idx = spanIdx(rows, n, only), cnt = Math.max(1, idx.length);
  const t = sumFlow(rows, idx), k = unit === "avg" ? 1 / cnt : 1;
  const v = (x: number) => x * k;
  const spend = t.needs + t.up + t.rich + t.fun;
  const lines = lineTotals(m, rows, idx);
  const period = only ? monthName(only) : `the last ${n} months`;
  const per = unit === "avg" && !only ? " a month" : "";
  const kept = t.left, afterTax = t.gross - t.taxes;
  const pct = (x: number) => (t.gross > 0 ? `${Math.round((x / t.gross) * 100)}%` : "–");
  const outlook = incomeOutlook(m);
  const ii = m.investment_income;
  const choices = t.up + t.rich + t.fun;
  return <>
    <div className="mo-tiles t2">
      <div className="mo-tile"><span>Income before tax</span><b>{fmtK(v(t.gross))}</b><em>{period}{per}</em></div>
      <div className="mo-tile"><span>Kept after tax and spending</span><b className={kept < 0 ? "down" : ""}>{fmtK(v(kept))}</b><em>{afterTax > 0 ? `${Math.round((kept / afterTax) * 100)}% of after-tax income` : period}</em></div>
    </div>
    {only ? <div className="fl-pick"><span><b>{monthName(only)}</b> <span className="meta">only</span></span>
      <span className="row"><button onClick={() => openMonth(only)}>Month detail ›</button><button onClick={() => setOnly(null)} aria-label="Show all months again">All months ✕</button></span></div>
      : <Seg label="Period" value={n} set={setN} opts={[[3, "3 months"], [6, "6 months"], [12, "12 months"]]} />}
    <Seg label="Show" value={unit} set={setUnit} opts={[["total", "Total"], ["avg", "A month"]]} />
    <div className="card flush"><FlowChart rows={rows} sel={only} onPick={(mo) => setOnly(only === mo ? null : mo)} />
      <div className="fl-key" aria-hidden="true">{INCOME.map(([, l, c]) => <span key={l}><i className={`fl-sw ${c}`} />{l}</span>)}</div>
      <div className="fl-key" aria-hidden="true">{OUT.map(([, l, c]) => <span key={l}><i className={`fl-sw ${c}`} />{l}</span>)}</div>
      <p className="note fl-cap">Left column: income. Right column: taxes, needs, choices and what was kept. Tap a month to look at only that month.</p></div>

    <h2>Where it came from<small>{period}{per}</small></h2>
    <div className="card flush">{INCOME.map(([key, label, cls]) => {
      const val = t[key as keyof typeof t] as number;
      if (val <= 0) return null;
      return <button key={key} className="mo-step tap" onClick={() => setSrc(key as "pay")} aria-label={`${label}: ${fmtFull(val)}, ${pct(val)} of income. Open`}>
        <div className="mo-split"><span><i className={`fl-sw ${cls}`} />{label}</span><span className="mo-num">{fmtK(v(val))} <small>{pct(val)}</small></span></div>
        <Bar value={val} max={t.gross} tone={cls} label={`${label} ${pct(val)} of income`} /></button>;
    })}
      {ii && <button className="mo-step tap" onClick={openInvest} aria-label={`Investment income, an estimate of ${fmtFull(ii.next12.taxable)} a year taxable. Open`}>
        <div className="mo-split"><span><i className="fl-sw fl-inv" />Investment income<span className="chip">estimate</span></span><span className="mo-num">{fmtK(ii.next12.all / 12 * (only ? 1 : unit === "avg" ? 1 : cnt))}<small> reinvested where paid</small></span></div>
        <div className="meta">{fmtK(ii.next12.taxable)} a year in taxable accounts, {fmtK(ii.next12.deferred + ii.next12.free)} inside 401(k)s, IRAs and the HSA. Tap for the breakdown.</div></button>}
    </div>

    <h2>Where it went<small>{period}{per}</small></h2>
    <div className="card flush">
      <button className="mo-step tap" onClick={() => go?.({ tab: "plan", sub: "tax" })} aria-label={`Taxes ${fmtFull(t.taxes)}. Open tax room`}>
        <div className="mo-split"><span><i className="fl-sw fl-tax" />Taxes</span><span className="mo-num">{fmtK(v(t.taxes))} <small>{pct(t.taxes)}</small></span></div>
        <Bar value={t.taxes} max={t.gross} tone="fl-tax" label={`Taxes ${pct(t.taxes)} of income`} /></button>
      <button className="mo-step tap" onClick={() => openCat("Needs", only ?? undefined)} aria-label={`Needs ${fmtFull(t.needs)}. Open its charges`}>
        <div className="mo-split"><span><i className="fl-sw fl-needs" />Needs<span className="meta"> everything outside the ten lines: mortgage, bills, groceries, insurance</span></span><span className="mo-num">{fmtK(v(t.needs))} <small>{pct(t.needs)}</small></span></div>
        <Bar value={t.needs} max={t.gross} tone="fl-needs" label={`Needs ${pct(t.needs)} of income`} /></button>
      {LAYERS.map(([key, label, what]) => {
        const val = t[key], ls = lines.filter((l) => l.layer === key);
        const cls = `fl-${key}`;
        return <details key={key} className="fl-layer"><summary aria-label={`${label} ${fmtFull(val)}. Show its lines`}>
          <div className="mo-split"><span><i className={`fl-sw ${cls}`} />{label}<span className="meta"> {what}</span></span><span className="mo-num">{fmtK(v(val))} <small>{pct(val)}</small></span></div>
          <Bar value={val} max={t.gross} tone={cls} label={`${label} ${pct(val)} of income`} /></summary>
          {ls.length ? ls.map((l) => <button key={l.key} className="mo-row tap fl-line" onClick={() => openCat(l.name, only ?? undefined)} aria-label={`${l.name}: ${fmtFull(l.value)}. Open its charges`}>
            <span className="mo-split"><span className="t">{l.name}</span><span className="mo-num">{fmtK(v(l.value))}</span></span></button>)
            : <div className="mo-row"><span className="meta">Nothing in {period}.</span></div>}
        </details>;
      })}
      <button className="mo-step tap" onClick={() => go?.({ tab: "plan", sub: "spend" })} aria-label={`Kept ${fmtFull(kept)}. Open the spend planner`}>
        <div className="mo-split"><span><i className="fl-sw fl-kept" />Kept<span className="meta"> saved from regular and extra pay</span></span><span className={`mo-num ${kept < 0 ? "down" : ""}`}>{fmtK(v(kept))} <small>{pct(kept)}</small></span></div>
        <Bar value={Math.max(0, kept)} max={t.gross} tone="ok" label={`Kept ${pct(kept)} of income`} /></button>
    </div>
    <p className="note">Needs against choices: of {fmtK(spend)} spent in {period}, {spend > 0 ? Math.round((t.needs / spend) * 100) : 0}% was needs and {spend > 0 ? Math.round((choices / spend) * 100) : 0}% choices. This cut follows the ten spending lines (everything outside them is a need), so it can differ from the top-line waterfall in Spending, which uses the dashboard's own needs and discretionary split. The two always add to the same total spent.</p>

    <h2>Income, next 12 months<small>{monthLabel(outlook.from)} to {monthLabel(outlook.to)}, before tax, an estimate</small></h2>
    <div className="card flush">{outlook.rows.map((r) => <button key={r.key} className="mo-row tap" onClick={() => setLook(r)} aria-label={`${r.label}: ${fmtFull(r.value)}. Open`}>
      <span className="mo-split"><span className="t">{r.label}</span><span className="mo-num">{fmtK(r.value)}</span></span></button>)}
      <div className="mo-row"><span className="t">Income before tax</span><b className="mo-num">{fmtK(outlook.gross)}</b></div>
      {ii && <button className="mo-row tap" onClick={openInvest}><span className="mo-split"><span className="t">Investment income<span className="meta"> reinvested, not in the total</span></span><span className="mo-num">{fmtK(ii.next12.all)}</span></span></button>}
    </div>
    <p className="note">Built from what the desk already holds: today's regular month, the bonus and LTIP its forecast schedules, and NCPT and AWT repeating their last 12 months. Taxes and spending for the same months are in Plan.</p>

    {src && <SourceSheet what={src} rows={rows} idx={idx} months={m.monthly ?? []} onClose={() => setSrc(null)} openMonth={(mo) => setOnly(mo)} />}
    {look && <OutlookSheet row={look} onClose={() => setLook(null)} />}
  </>;
}

/** A compact version for the top of Spending: the chart, with a way into the page. */
export function FlowCard({ m, open }: { m: MoneyFile; open: (month?: string) => void }) {
  const rows = flowMonths(m);
  if (!rows.length) return null;
  return <>
    <h2>Income and outflows<button className="lnk" onClick={() => open()}>Open</button></h2>
    <div className="card flush"><FlowChart rows={rows} onPick={(mo) => open(mo)} />
      <div className="fl-key" aria-hidden="true">{INCOME.map(([, l, c]) => <span key={l}><i className={`fl-sw ${c}`} />{l}</span>)}</div>
      <p className="note fl-cap">Each month: income on the left, taxes, needs, choices and what was kept on the right. Tap a month, or open the page for income sources, needs against choices and the next 12 months.</p></div>
  </>;
}
