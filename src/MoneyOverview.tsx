import "./moneyScreens.css";
import { GearIcon, RefreshIcon } from "./Chrome.tsx";
import type { Insight, MoneyFile } from "./lib/moneyTypes.ts";
import { fmtFull, fmtK, freeToPlan, investmentsToCheck, savedSpent, shortDate, taxRoomUnused } from "./lib/moneyFormat.ts";

/** A thin horizontal bar drawn in SVG (no inline style under the CSP). Values are in the same units as max. */
export function Bar({ from = 0, value, max, tone = "", ticks = [], tall = false, label }: { from?: number; value: number; max: number; tone?: string; ticks?: number[]; tall?: boolean; label?: string }) {
  const k = max > 0 ? 100 / max : 0;
  const x = Math.max(0, Math.min(100, from * k)), w = Math.max(0, Math.min(100 - x, value * k));
  return <svg className={`mo-bar${tall ? " tall" : ""}`} viewBox="0 0 100 10" preserveAspectRatio="none" role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
    <rect className="track" x="0" y="2" width="100" height="6" rx="1" />
    <rect className={`fill ${tone}`} x={x} y="2" width={w} height="6" rx="1" />
    {ticks.map((t) => <line key={t} className="tick" x1={Math.min(100, t * k)} x2={Math.min(100, t * k)} y1="0" y2="10" vectorEffect="non-scaling-stroke" />)}
  </svg>;
}

const TONE: Record<Insight["tone"], { cls: string; icon: string; word: string }> = {
  good: { cls: "ok", icon: "▲", word: "Good" },
  watch: { cls: "warn", icon: "▼", word: "Watch" },
  info: { cls: "info", icon: "●", word: "Note" },
};

const Tile = ({ label, value, sub, bad = false }: { label: string; value: string; sub: string; bad?: boolean }) => (
  <div className={`mo-tile${bad ? " bad" : ""}`} role="group" aria-label={`${label}: ${value}, ${sub}`}>
    <span>{label}</span><b>{value}</b><em>{sub}</em>
  </div>
);

/** The mock's insight shape: a pill, a bold title, a grey explanation. The desk sends `title`; without one, the first clause stands in. */
const split = (x: Insight): [string, string] => {
  if (x.title) return [x.title, x.text];
  const m = x.text.match(/^(.{8,60}?)(?::\s+|\.\s+)(.+)$/s);
  return m ? [m[1], m[2]] : [x.text, ""];
};

const sparkPath = (v: number[]) => {
  const lo = Math.min(...v), hi = Math.max(...v), span = hi - lo || 1;
  return v.map((y, i) => `${i ? "L" : "M"}${(i / (v.length - 1)) * 100} ${46 - ((y - lo) / span) * 42}`).join(" ");
};

/** The navy hero: net worth, its 12-month change and a sparkline. */
export function MoneyOverview({ m, offline = false, through, onRefresh, onSettings }: { m: MoneyFile; offline?: boolean; through: string; onRefresh: () => void; onSettings: () => void }) {
  const nw = m.balance_sheet.now.net_worth;
  const trend = m.net_worth?.trend ?? [];
  const chg = m.net_worth?.change_12m;
  return <div className="hero" role="group" aria-label={`Net worth ${fmtFull(nw)}`}>
    <div className="lab"><span>Net worth</span>
      <span>{offline ? "Offline copy · " : ""}{through}
        <button className="icon" onClick={onRefresh} aria-label="Refresh"><RefreshIcon /></button>
        <button className="icon" onClick={onSettings} aria-label="Settings"><GearIcon /></button></span></div>
    <div className="big">{fmtFull(nw)}</div>
    {chg != null && <div className="chg">{chg >= 0 ? "+" : "−"}{fmtFull(Math.abs(chg))} in 12 months{nw - chg > 0 ? ` (${(Math.abs(chg) / (nw - chg) * 100).toFixed(1)}%)` : ""}</div>}
    {trend.length > 1 && <svg className="spark" viewBox="0 0 100 48" preserveAspectRatio="none" aria-hidden="true"><path d={sparkPath(trend)} vectorEffect="non-scaling-stroke" /></svg>}
  </div>;
}

/** Overview below the hero: tiles, insights, business totals, upcoming bills (bills move to Activity). */
export function MoneyOverviewBody({ m }: { m: MoneyFile }) {
  const [saved, spent] = savedSpent(m);
  const free = freeToPlan(m);
  const inv = investmentsToCheck(m);
  return <>
    <div className="mo-tiles">
      <Tile label={`Saved vs spent, ${m.year.label}`} value={`${saved} / ${spent}`} sub="saved / spent, after tax, incl. what is due this month" />
      <Tile label={`Free to plan, ${m.year.label}`} value={fmtK(free)} sub={free < 0 ? "plans are over budget" : `at a ${m.plan.target}% savings rate`} bad={free < 0} />
      <Tile label="Tax room unused" value={fmtK(taxRoomUnused(m))} sub={`${m.tax.room.length} accounts`} />
      <Tile label="Investments to check" value={String(inv.count)} sub="off target or idle cash" bad={inv.count > 0} />
    </div>

    <h2>Insights</h2>
    {m.insights.length ? <div className="card flush">{m.insights.map((x) => {
      const t = TONE[x.tone] ?? TONE.info;
      const [title, text] = split(x);
      return <div className="mo-ins" key={x.id}><span className={`chip ${t.cls}`}><span aria-hidden="true">{t.icon} </span>{t.word}</span>
        <span className="ti">{title}</span>{text && <span className="tx">{text}</span>}</div>;
    })}</div> : <div className="empty">No insights today.</div>}

    {m.businesses.length > 0 && <>
      <h2>Businesses<small>totals only</small></h2>
      <div className="card flush">{m.businesses.map((b) => <div className="mo-row" key={b.name}>
        <span><span className="t">{b.name}</span><span className="meta"> · year to date {fmtK(b.ytd_net)}</span></span>
        <span className="mo-num" aria-label={`${b.name} net cash flow, 12 months, ${fmtK(b.net_cash_flow_12m)}`}>{fmtK(b.net_cash_flow_12m)}<span className="meta"> 12 mo</span></span>
      </div>)}</div>
    </>}

    <h2>Upcoming bills</h2>
    {m.bills.length ? <div className="card flush">{m.bills.map((b, i) => <div className="mo-row" key={`${b.date}-${b.name}-${i}`}>
      <span><span className="t">{b.name}</span><span className="meta"> · {shortDate(b.date)} · {b.kind}</span></span>
      <span className="mo-num">{fmtK(b.amount)}</span>
    </div>)}</div> : <div className="empty">No bills coming up.</div>}
  </>;
}
