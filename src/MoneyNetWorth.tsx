/* Net worth: every account on the balance sheet, grouped, and a 10-year forecast of assets, debts and net worth in three cases.
   The desk builds all of it (src/net_worth.py, the same projection the cash forecast and dashboard use); this file draws it and takes
   the plans off it. Tap a group for its accounts, a year for what the base case holds then. */
import { useState } from "react";
import { Sheet } from "./Chrome.tsx";
import type { Go } from "./Chrome.tsx";
import type { BalanceLine, MoneyFile, PlanState } from "./lib/moneyTypes.ts";
import { fmtK } from "./lib/moneyEngine.ts";
import { fmtFull } from "./lib/moneyFormat.ts";
import { groupsOf, planDelta, yearIndex, yearLabel } from "./lib/moneyNetWorth.ts";
import type { GroupRow } from "./lib/moneyNetWorth.ts";
import { Bar } from "./MoneyOverview.tsx";

const YEARS: [number, string][] = [[1, "1 yr"], [2, "2 yrs"], [5, "5 yrs"], [10, "10 yrs"]];
const monthName = (ym: string) => { const [y, m] = ym.split("-"); return `${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][Number(m) - 1] ?? m} ${y}`; };

function Chart({ hist, series, sel, histN }: { hist: number[]; series: { key: string; vals: number[] }[]; sel: number; histN: number }) {
  const n = hist.length + (series[0]?.vals.length ?? 0);
  const all = hist.concat(...series.map((s) => s.vals));
  const lo = Math.min(...all), hi = Math.max(...all), span = hi - lo || 1;
  const W = 300, H = 150, x = (i: number) => (n > 1 ? (i * W) / (n - 1) : 0), y = (v: number) => H - 8 - ((v - lo) / span) * (H - 16);
  const line = (vals: number[], from: number) => vals.map((v, i) => `${x(from + i)},${y(v)}`).join(" ");
  const nowAt = hist.length - 1;
  return <svg className="nw-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Net worth: ${fmtK(hist[nowAt] ?? 0)} now, in ${series.map((s) => `${s.key} ${fmtK(s.vals[s.vals.length - 1] ?? 0)}`).join(", ")} at the end`}>
    <line className="nowline" x1={x(nowAt)} x2={x(nowAt)} y1="0" y2={H} />
    <line className="selline" x1={x(histN + sel)} x2={x(histN + sel)} y1="0" y2={H} />
    <polyline className="hist" points={line(hist, 0)} />
    {series.map((s) => <polyline key={s.key} className={`fc ${s.key}`} points={`${x(nowAt)},${y(hist[nowAt])} ${line(s.vals, hist.length)}`} />)}
    {series.map((s) => <circle key={s.key} className={`dot ${s.key}`} cx={x(histN + sel)} cy={y(s.vals[sel] ?? 0)} r="3.2" />)}
  </svg>;
}

function GroupSheet({ g, then, label, onClose, go }: { g: GroupRow; then?: number; label: string; onClose: () => void; go?: (x: Go) => void }) {
  const invest = /401|IRA|Taxable|HSA/i.test(g.name);
  return <Sheet title={g.name} onClose={onClose}>
    <div className="card flush">{g.lines.map((l: BalanceLine) => <div className="mo-row" key={l.line}>
      <span><span className="t">{l.line}</span>{l.stale && <span className="chip warn">old</span>}<span className="meta nw-basis">{l.basis}</span></span>
      <span className="mo-num">{fmtFull(l.value)}</span></div>)}
      <div className="mo-row"><span className="t">Total</span><span className="mo-num">{fmtFull(g.now)}</span></div>
    </div>
    {then != null && <p className="note">{label}, base case: {fmtFull(then)}.</p>}
    {g.name === "Real estate" && <p className="note">These are estimates from the last Zillow value you typed on the desk's Admin screen, grown at the yearly rate there. Type a newer value and date there and every figure here follows.</p>}
    {invest && go && <button className="btn" onClick={() => { onClose(); go({ tab: "invest" }); }}>Open Invest</button>}
    <button className="btn" onClick={onClose}>Close</button>
  </Sheet>;
}

export function NetWorth({ m, plan, go }: { m: MoneyFile; plan: PlanState; go?: (g: Go) => void }) {
  const bs = m.balance_sheet, path = bs.path, lines = bs.lines;
  const [yrs, setYrs] = useState(5);
  const [open, setOpen] = useState<string | null>(null);
  const [withPlans, setWithPlans] = useState(true);
  if (!path || !lines || !path.scenarios.length) return <>
    <h2>Net worth</h2>
    <div className="card flush">
      <div className="mo-row"><span className="t">Assets</span><span className="mo-num">{fmtFull(bs.now.assets ?? 0)}</span></div>
      <div className="mo-row"><span className="t">Debts</span><span className="mo-num">{fmtFull(bs.now.liabilities ?? 0)}</span></div>
      <div className="mo-row"><span className="t">Net worth</span><span className="mo-num">{fmtFull(bs.now.net_worth ?? 0)}</span></div>
    </div>
    <p className="note">Every account and the 10-year forecast arrive with the desk's next update.</p>
  </>;
  const delta = planDelta(m, plan, path.months);
  const plansOn = delta.some((d) => d !== 0);
  const use = plansOn && withPlans;
  const adj = (vals: number[]) => vals.map((v, i) => v - (use ? delta[i] ?? 0 : 0));
  const sel = yearIndex(path, yrs), label = yearLabel(path, yrs);
  const series = path.scenarios.map((s) => ({ key: s.key, label: s.label, invest: s.invest, home: s.home, nw: adj(s.nw), assets: s.assets, debts: s.debts }));
  const base = series.find((s) => s.key === "base") ?? series[0];
  const nowNw = bs.now.net_worth ?? path.start;
  const groups = groupsOf(lines);
  const assets = groups.filter((g) => g.side === "asset"), debts = groups.filter((g) => g.side === "debt");
  const totalA = assets.reduce((a, g) => a + g.now, 0), totalD = debts.reduce((a, g) => a + g.now, 0);
  const thenOf = (g: GroupRow) => path.base_groups[g.name]?.[sel];
  const maxA = Math.max(1, ...assets.map((g) => Math.max(g.now, thenOf(g) ?? 0)));
  const maxD = Math.max(1, ...debts.map((g) => Math.max(g.now, thenOf(g) ?? 0)));
  const stale = lines.filter((l) => l.stale);
  const sheet = open ? groups.find((g) => `${g.side}-${g.name}` === open) : undefined;
  const planCut = use ? delta[sel] ?? 0 : 0;
  const moveLine = (g: GroupRow) => { const t = thenOf(g); if (t == null) return ""; const d = t - g.now; return `${d >= 0 ? "+" : "−"}${fmtK(Math.abs(d))}`; };
  return <>
    <div className="mo-tiles t2">
      <div className="mo-tile"><span>Net worth now</span><b>{fmtK(nowNw)}</b><em>{fmtK(totalA)} owned, {fmtK(totalD)} owed</em></div>
      <div className="mo-tile"><span>{label}, base case</span><b>{fmtK(base.nw[sel] ?? 0)}</b><em className={(base.nw[sel] ?? 0) >= nowNw ? "up" : "down"}>{(base.nw[sel] ?? 0) >= nowNw ? "+" : "−"}{fmtK(Math.abs((base.nw[sel] ?? 0) - nowNw))}</em></div>
    </div>
    <h2>Net worth ahead<small>{path.hist_months.length ? `since ${monthName(path.hist_months[0])}` : ""}</small></h2>
    <div className="card">
      <Chart hist={path.hist} series={series.map((s) => ({ key: s.key, vals: s.nw }))} sel={sel} histN={path.hist.length} />
      <div className="mo-split meta"><span>Actual to {monthName(path.hist_months[path.hist_months.length - 1] ?? "")}</span><span>{path.months.length / 12} years ahead</span></div>
      <div className="mo-seg" role="group" aria-label="Year to read">
        {YEARS.map(([y, l]) => <button key={y} aria-pressed={yrs === y} onClick={() => setYrs(y)}>{l}</button>)}
      </div>
      <div className="mo-step">{series.map((s) => <button key={s.key} className="mo-row tap" onClick={() => document.getElementById("nw-groups")?.scrollIntoView({ behavior: "smooth", block: "start" })}
        aria-label={`${s.label} case, ${label}: ${fmtFull(s.nw[sel] ?? 0)}. Show what it holds`}>
        <span className="mo-split"><span className="t"><i className={`nw-key ${s.key}`} />{s.label}<span className="meta"> · investments {s.invest}% · homes {s.home == null ? "own rates" : `${s.home}%`}</span></span><span className="mo-num">{fmtK(s.nw[sel] ?? 0)}</span></span></button>)}
      </div>
      {plansOn && <label className="nw-plans"><input type="checkbox" checked={withPlans} onChange={(e) => setWithPlans(e.target.checked)} /> Take my plans off it <span className="meta">({fmtK(Math.abs(delta[sel] ?? 0))} by {label})</span></label>}
    </div>

    <h2 id="nw-groups">What the base case holds<small>{label}</small></h2>
    <div className="card flush">
      {assets.map((g) => <button key={g.name} className="mo-row tap mo-mix" onClick={() => setOpen(`asset-${g.name}`)} aria-label={`${g.name}: ${fmtFull(g.now)} now, ${fmtFull(thenOf(g) ?? g.now)} in ${label}. Show its accounts`}>
        <span className="mo-split"><span className="t">{g.name}<span className="meta"> · now {fmtK(g.now)} ({moveLine(g)})</span></span><span className="mo-num">{fmtK(thenOf(g) ?? g.now)}</span></span>
        <Bar value={thenOf(g) ?? g.now} max={maxA} from={0} label="" /></button>)}
      {planCut !== 0 && <div className="mo-row"><span className="t">Your plans<span className="meta"> · cash spent, not in the groups above</span></span><span className="mo-num">−{fmtK(Math.abs(planCut))}</span></div>}
      {debts.map((g) => <button key={g.name} className="mo-row tap mo-mix" onClick={() => setOpen(`debt-${g.name}`)} aria-label={`${g.name} owed: ${fmtFull(g.now)} now, ${fmtFull(thenOf(g) ?? g.now)} in ${label}. Show its accounts`}>
        <span className="mo-split"><span className="t">{g.name} owed<span className="meta"> · now {fmtK(g.now)} ({moveLine(g)})</span></span><span className="mo-num">−{fmtK(thenOf(g) ?? g.now)}</span></span>
        <Bar value={thenOf(g) ?? g.now} max={maxD} tone="muted" label="" /></button>)}
    </div>

    <h2>Balance sheet today</h2>
    <div className="card flush">
      <div className="mo-mh"><span>Assets</span><span>{fmtFull(totalA)}</span></div>
      {assets.map((g) => <button key={g.name} className="mo-row tap" onClick={() => setOpen(`asset-${g.name}`)} aria-label={`${g.name}: ${fmtFull(g.now)}. Show its accounts`}>
        <span className="mo-split"><span className="t">{g.name}<span className="meta"> · {g.lines.length} {g.lines.length === 1 ? "account" : "accounts"}{g.lines.some((l) => l.stale) ? " · one is old" : ""}</span></span><span className="mo-num">{fmtFull(g.now)}<small> {Math.round((g.now / (totalA || 1)) * 100)}%</small></span></span></button>)}
      <div className="mo-mh"><span>Debts</span><span>{fmtFull(totalD)}</span></div>
      {debts.map((g) => <button key={g.name} className="mo-row tap" onClick={() => setOpen(`debt-${g.name}`)} aria-label={`${g.name}: ${fmtFull(g.now)}. Show its accounts`}>
        <span className="mo-split"><span className="t">{g.name}<span className="meta"> · {g.lines.length} {g.lines.length === 1 ? "account" : "accounts"}</span></span><span className="mo-num">{fmtFull(g.now)}</span></span></button>)}
      <div className="mo-row"><span className="t"><b>Net worth</b></span><span className="mo-num"><b>{fmtFull(totalA - totalD)}</b></span></div>
    </div>
    {stale.length > 0 && <p className="note">{stale.map((l) => `${l.line}: ${l.basis.toLowerCase()}`).join(". ")}. Old values are carried forward until someone updates them; the desk's Admin screen is the place to type a home value.</p>}

    <h2>How it is worked out</h2>
    <div className="card">{(bs.notes ?? []).map((n, i) => <p className="note nw-note" key={i}>{n}</p>)}</div>
    <p className="note">An estimate from today's balances and the desk's cash forecast, not a promise.</p>
    {sheet && <GroupSheet g={sheet} then={thenOf(sheet)} label={label} onClose={() => setOpen(null)} go={go} />}
  </>;
}
