import "./moneyScreens.css";
import type { MoneyFile } from "./lib/moneyTypes.ts";
import { fmtFull, fmtK } from "./lib/moneyFormat.ts";
import { Bar } from "./MoneyOverview.tsx";

/** $1.03M for a million or more, otherwise the usual short form. */
const big = (n: number) => (Math.abs(n) >= 1e6 ? `$${(n / 1e6).toFixed(2)}M` : fmtK(n));
const monthName = (ym: string) => new Date(`${ym}-01T00:00:00`).toLocaleDateString("en-US", { month: "short" });

/** A filled area chart of the month-end balances, drawn in SVG (no inline styles under the CSP). */
function Trend({ labels, values }: { labels: string[]; values: number[] }) {
  const lo = Math.min(...values), hi = Math.max(...values), span = hi - lo || 1;
  const pad = span * 0.08, a = lo - pad, b = hi + pad;
  const W = 340, H = 150, L = 44, R = 330, T = 12, B = 124;
  const x = (i: number) => L + ((R - L) * i) / Math.max(1, values.length - 1), y = (v: number) => B - ((B - T) * (v - a)) / (b - a);
  const line = values.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(" ");
  const ticks = [a + pad, (a + b) / 2, b - pad];
  const pick = [0, Math.floor((values.length - 1) / 2), values.length - 1];
  return <svg className="mo-chart trend" viewBox={`0 0 ${W} ${H}`} role="img"
    aria-label={`Invested balance, ${labels[0]} ${fmtK(values[0])} to ${labels[labels.length - 1]} ${fmtK(values[values.length - 1])}`}>
    {ticks.map((v) => <g key={v}><line className="grid" x1={L} x2={R} y1={y(v)} y2={y(v)} /><text x={L - 6} y={y(v) + 3} textAnchor="end">{fmtK(v)}</text></g>)}
    <path className="area" d={`${line} L${x(values.length - 1)} ${B} L${L} ${B} Z`} />
    <path className="all" d={line} />
    <circle className="pt" cx={x(values.length - 1)} cy={y(values[values.length - 1])} r="3.5" />
    {pick.map((i) => <text key={i} x={x(i)} y={B + 16} textAnchor={i === 0 ? "start" : i === values.length - 1 ? "end" : "middle"}>{monthName(labels[i])}</text>)}
  </svg>;
}

function Holdings({ rows, total }: { rows: { name: string; value: number }[]; total: number }) {
  return <div className="card flush">{rows.map((r) => <div className="mo-step" key={r.name}>
    <div className="mo-split"><span>{r.name}</span><span className="mo-num">{fmtK(r.value)} <small>{total > 0 ? ((r.value / total) * 100).toFixed(1) : "0"}%</small></span></div>
    <Bar value={r.value} max={Math.max(...rows.map((x) => x.value), 1)} label={`${r.name} ${fmtK(r.value)}`} />
  </div>)}</div>;
}

/** Invest: totals, the 13-month balance trend, what you hold by asset class and by account type. */
export function MoneyInvest({ m }: { m: MoneyFile }) {
  const inv = m.investments;
  if (!inv) return <div className="empty">Investment figures arrive with the next update from the desk.</div>;
  const cls = [...m.allocation.classes].sort((a, b) => b.value - a.value);
  const top = cls.slice(0, 8), rest = cls.slice(8).reduce((s, c) => s + c.value, 0);
  const classRows = rest > 0 ? [...top, { name: "Other", value: rest }] : top;
  const classTotal = cls.reduce((s, c) => s + c.value, 0);
  const byKind = new Map<string, number>();
  for (const a of m.allocation.accounts) byKind.set(a.kind, (byKind.get(a.kind) ?? 0) + a.value);
  const kinds = [...byKind].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
  const kindTotal = kinds.reduce((s, k) => s + k.value, 0);
  const up = inv.change_12m >= 0;
  return <>
    <div className="mo-tiles t2">
      <div className="mo-tile"><span>Total invested</span><b>{big(inv.total)}</b><em>brokerage, 401(k), IRA, UTMA, HSA</em></div>
      <div className="mo-tile"><span>12-month change</span><b className={up ? "up" : "down"}>{up ? "+" : "\u2212"}{fmtK(Math.abs(inv.change_12m))}</b><em>{(Math.abs(inv.change_pct) * 100).toFixed(1)}%, includes contributions</em></div>
      <div className="mo-tile"><span>Tax-advantaged, year to date</span><b>{fmtK(inv.tax_advantaged_ytd)}</b><em>contributions detected</em></div>
      <div className="mo-tile"><span>Dividends, year to date</span><b>{fmtK(inv.dividends_ytd)}</b><em>brokerage</em></div>
    </div>
    {inv.trend.length > 1 && <>
      <h2>Balance trend<small>{inv.trend.length} months</small></h2>
      <div className="card flush"><Trend labels={inv.trend_labels} values={inv.trend} />
        <div className="mo-split meta"><span>{fmtFull(inv.trend[inv.trend.length - 1])} now</span><span>{monthName(inv.trend_labels[0])}: {fmtFull(inv.trend[0])}</span></div></div>
    </>}
    {classRows.length > 0 && <><h2>What you hold<small>by asset class</small></h2><Holdings rows={classRows} total={classTotal} /></>}
    {kinds.length > 0 && <><h2>By account type</h2><Holdings rows={kinds} total={kindTotal} /></>}
  </>;
}
