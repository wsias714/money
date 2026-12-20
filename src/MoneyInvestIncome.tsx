/* Investment income (Wade 12-08): what the portfolio paid out in the last 12 months and the estimate for the next 12, by how it is taxed.
   The desk reads the payouts from the ledger (src/investment_income.py). Most is reinvested where it is paid, so it is shown beside
   household income, not inside it. Tap an account or a fund for the twelve months behind it. */
import { useState } from "react";
import "./MoneyFlow.css";
import type { InvestmentIncome, MoneyFile, TaxKind } from "./lib/moneyTypes.ts";
import type { Go } from "./Chrome.tsx";
import { Sheet } from "./Chrome.tsx";
import { fmtFull, fmtK } from "./lib/moneyFormat.ts";
import { monthLabel } from "./lib/moneyEngine.ts";
import { monthName } from "./lib/moneyCharges.ts";
import { lumpyMonth } from "./lib/moneyFlow.ts";
import { Bar } from "./MoneyOverview.tsx";

const KINDS: [TaxKind, string, string, string][] = [
  ["taxable", "Taxable accounts", "fl-inv-t", "Taxed this year, paid or reinvested. The tax plan expects some of it."],
  ["deferred", "401(k)s and IRAs", "fl-inv-d", "Reinvested inside the account; taxed only when you take the money out."],
  ["free", "Roth IRAs and HSA", "fl-inv-f", "Reinvested inside the account; not taxed if the rules are followed."],
  ["kids", "Kids' accounts", "fl-inv-k", "The children's custodial accounts, not the household's."],
];
type Mode = "taxable" | "all";

function Chart({ ii, mode, sel, onPick }: { ii: InvestmentIncome; mode: Mode; sel: string | null; onPick: (m: string) => void }) {
  const cols = [...ii.months.map((r) => ({ ...r, est: false })), ...ii.next.map((r) => ({ ...r, est: true }))];
  const kinds = (mode === "taxable" ? ["taxable"] : ["taxable", "deferred", "free", "kids"]) as TaxKind[];
  const tot = (r: (typeof cols)[number]) => kinds.reduce((s, k) => s + r[k], 0);
  const top = Math.max(1, ...cols.map(tot)) * 1.05;
  const W = 340, H = 150, L = 34, R = 336, T = 8, B = 124, step = (R - L) / cols.length, bw = Math.max(4, step - 3);
  const y = (v: number) => B - ((B - T) * v) / top;
  return <svg className="fl-chart" viewBox={`0 0 ${W} ${H}`} role="group" aria-label="Investment income by month, the last 12 months and the estimate for the next 12. Tap a month.">
    {[0, top / 2, top].map((v) => <g key={v}><line className="grid" x1={L} x2={R} y1={y(v)} y2={y(v)} /><text x={L - 5} y={y(v) + 3} textAnchor="end">{fmtK(v)}</text></g>)}
    {cols.map((r, i) => {
      let acc = 0; const x = L + i * step + (step - bw) / 2, on = sel === r.month;
      return <g key={`${r.month}-${r.est}`} className={`fl-col${r.est ? " est" : ""}${on ? " on" : ""}${sel && !on ? " dim" : ""}`} role="button" tabIndex={0} aria-pressed={on}
        aria-label={`${monthName(r.month)}${r.est ? " estimate" : ""}: ${fmtFull(tot(r))}. Show it`} onClick={() => onPick(r.month)}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onPick(r.month); } }}>
        <rect className="hit" x={L + i * step} y={T} width={step} height={B - T + 20} />
        {on && <rect className="selbg" x={L + i * step + 0.5} y={T} width={step - 1} height={B - T} />}
        {kinds.map((k) => { const v = r[k]; if (v <= 0) return null; const e = <rect key={k} className={KINDS.find((q) => q[0] === k)![2]} x={x} y={y(acc + v)} width={bw} height={Math.max(0.8, y(acc) - y(acc + v) - 0.5)} />; acc += v; return e; })}
        {(i % 3 === 0 || i === 12) && <text className="mon" x={L + i * step + step / 2} y={B + 14} textAnchor="middle">{monthLabel(r.month).slice(0, 3)}</text>}
      </g>;
    })}
    <line className="axis" x1={L} x2={R} y1={B} y2={B} />
    <line className="nowline" x1={L + 12 * step} x2={L + 12 * step} y1={T} y2={B} />
    <text className="mon" x={L + 12 * step + 4} y={T + 8}>estimate →</text>
  </svg>;
}

type Detail = { title: string; sub: string; series: number[]; value?: number; yld?: number; tax: TaxKind; share: number; ii: InvestmentIncome };

function DetailSheet({ d, onClose, go }: { d: Detail; onClose: () => void; go?: (g: Go) => void }) {
  const months = d.ii.months.map((r) => r.month), total = d.series.reduce((a, b) => a + b, 0), max = Math.max(1, ...d.series);
  const q = KINDS.find((k) => k[0] === d.tax)!;
  return <Sheet title={d.title} onClose={onClose}>
    <div className="card flush">
      <div className="mo-row"><span className="t">Paid out, last 12 months</span><b className="mo-num">{fmtFull(total)}</b></div>
      <div className="mo-row"><span className="t">Share of all investment income</span><span className="mo-num">{(d.share * 100).toFixed(1)}%</span></div>
      {d.value != null && d.value > 0 && <div className="mo-row"><span className="t">Account value<span className="meta"> payout as a share of it</span></span><span className="mo-num">{fmtK(d.value)} <small>{((d.yld ?? 0) * 100).toFixed(1)}%</small></span></div>}
      <div className="mo-row"><span className="t">How it is taxed</span><span className="mo-num">{q[1]}</span></div>
    </div>
    <h2>Month by month</h2>
    <div className="card flush">{months.map((mo, i) => <div className="mo-step" key={mo}>
      <div className="mo-split"><span>{monthName(mo)}</span><span className="mo-num">{fmtFull(d.series[i] ?? 0)}</span></div>
      <Bar value={d.series[i] ?? 0} max={max} label={`${monthName(mo)} ${fmtFull(d.series[i] ?? 0)}`} /></div>)}</div>
    <p className="note">{d.sub} {q[3]}</p>
    {go && <button className="lnk" onClick={() => { onClose(); go({ tab: "assets", view: "inv" }); }}>Open Assets ›</button>}
  </Sheet>;
}

/** The page. `m.investment_income` is absent until the desk has sent it. */
export function InvestIncomePage({ m, go }: { m: MoneyFile; go?: (g: Go) => void }) {
  const ii = m.investment_income;
  const [mode, setMode] = useState<Mode>("taxable");
  const [sel, setSel] = useState<string | null>(null);
  const [det, setDet] = useState<Detail | null>(null);
  if (!ii) return <div className="empty">Investment income arrives with the next update from the desk.</div>;
  const total = ii.t12.all || 1;
  const invested = m.investments?.total ?? ii.accounts.reduce((s, a) => s + a.value, 0);
  const picked = sel ? [...ii.months.map((r) => ({ ...r, est: false })), ...ii.next.map((r) => ({ ...r, est: true }))].find((r) => r.month === sel) ?? null : null;
  const lump = lumpyMonth(ii.months.map((r) => ({ month: r.month, v: r.taxable + r.deferred + r.free + r.kids })));
  const tp = ii.tax_plan;
  const kinds = KINDS.filter(([k]) => ii.next12[k] > 0 || ii.t12[k] > 0);
  return <>
    <div className="mo-tiles t2">
      <div className="mo-tile"><span>Estimate, next 12 months</span><b>{fmtK(ii.next12.all)}</b><em>the last 12 months repeated</em></div>
      <div className="mo-tile"><span>Taxable, next 12 months</span><b>{fmtK(ii.next12.taxable)}</b><em>{fmtK(ii.next12.taxable / 12)} a month</em></div>
      <div className="mo-tile"><span>Paid out, last 12 months</span><b>{fmtK(ii.t12.all)}</b><em>{invested > 0 ? `${((ii.t12.all / invested) * 100).toFixed(1)}% of everything invested` : "actual"}</em></div>
      <div className="mo-tile"><span>Year to date</span><b>{fmtK(ii.ytd)}</b><em>through {monthLabel(ii.last_month)} and this month so far</em></div>
    </div>
    <div className="mo-seg" role="group" aria-label="Which accounts"><button aria-pressed={mode === "taxable"} onClick={() => setMode("taxable")}>Taxable only</button><button aria-pressed={mode === "all"} onClick={() => setMode("all")}>All accounts</button></div>
    <div className="card flush"><Chart ii={ii} mode={mode} sel={sel} onPick={(mo) => setSel(sel === mo ? null : mo)} />
      <div className="fl-key" aria-hidden="true">{KINDS.filter(([k]) => mode === "all" || k === "taxable").map(([k, l, c]) => <span key={k}><i className={`fl-sw ${c}`} />{l}</span>)}</div>
      <div className="mo-split meta fl-read">{picked
        ? <><span>{monthName(picked.month)}{picked.est ? " (estimate)" : ""}: {fmtFull(picked.taxable + (mode === "all" ? picked.deferred + picked.free + picked.kids : 0))}</span><button className="lnk" onClick={() => setSel(null)}>Clear</button></>
        : <span>Tap a month. Left of the line is what was paid; right of it repeats the same month a year earlier.</span>}</div>
    </div>
    {lump && <p className="note">{monthName(lump.month)} paid {fmtK(lump.v)}, far above any other month: year-end fund distributions, mostly reinvested inside the 401(k). The estimate repeats it for the same month next year, though a fund distribution like that may not recur.</p>}

    <h2>By how it is taxed<small>next 12 months</small></h2>
    <div className="card flush">{kinds.map(([k, label, cls, what]) => <div className="mo-step" key={k}>
      <div className="mo-split"><span><i className={`fl-sw ${cls}`} />{label}</span><span className="mo-num">{fmtK(ii.next12[k])} <small>{Math.round((ii.t12[k] / total) * 100)}%</small></span></div>
      <Bar value={ii.t12[k]} max={total} tone={cls} label={`${label} ${Math.round((ii.t12[k] / total) * 100)} percent`} /><div className="meta">{what}</div></div>)}</div>

    {tp && <div className="card"><div className="mo-split"><span>Taxable payouts, last 12 months</span><b className="mo-num">{fmtFull(tp.taxable_t12)}</b></div>
      <div className="mo-split"><span>The tax plan assumes, interest and dividends</span><b className="mo-num">{fmtFull(tp.assumed)}</b></div>
      <p className="note">The assumption comes from the filed 2025 return. {tp.taxable_t12 < tp.assumed * 0.85 ? "The ledger's payouts run lower, so the plan is cautious here." : tp.taxable_t12 > tp.assumed * 1.15 ? "The ledger's payouts run higher; the plan may be light." : "The two are close."} <button className="lnk" onClick={() => go?.({ tab: "plan", sub: "tax" })}>Tax room ›</button></p></div>}

    <h2>By account<small>tap one</small></h2>
    <div className="card flush">{ii.accounts.map((a) => <button key={`${a.kind}-${a.n}`} className="mo-row tap" aria-label={`${a.kind} ${a.n}: paid ${fmtFull(a.t12)}. Open`}
      onClick={() => setDet({ title: `${a.kind === "UTMA" ? "UTMA (custodial)" : a.kind}${a.of > 1 ? ` ${a.n}` : ""}`, sub: "Dividends, fund interest and capital-gain distributions credited to this account.", series: a.series, value: a.value, yld: a.yield, tax: a.tax, share: a.t12 / total, ii })}>
      <span className="mo-split"><span className="t">{a.kind === "UTMA" ? "UTMA (custodial)" : a.kind}{a.of > 1 ? ` ${a.n}` : ""}<span className="meta"> {(a.yield * 100).toFixed(1)}% of {fmtK(a.value)}</span></span><span className="mo-num">{fmtK(a.t12)}</span></span></button>)}</div>

    <h2>By fund<small>the biggest payers, last 12 months</small></h2>
    <div className="card flush">{ii.funds.map((f) => <button key={`${f.fund}-${f.tax}`} className="mo-row tap" aria-label={`${f.fund}: paid ${fmtFull(f.t12)}. Open`}
      onClick={() => setDet({ title: f.fund, sub: "Everything this fund paid, across the accounts that hold it.", series: f.series, tax: f.tax, share: f.t12 / total, ii })}>
      <span className="mo-split"><span className="t">{f.fund}<span className="meta"> {KINDS.find((k) => k[0] === f.tax)![1]}</span></span><span className="mo-num">{fmtK(f.t12)}</span></span></button>)}</div>

    <p className="note">{ii.basis} It is not added to household income or to the net worth forecast: the forecast's investment return already includes it, and most of it never reaches the bank.</p>
    {det && <DetailSheet d={det} onClose={() => setDet(null)} go={go} />}
  </>;
}
