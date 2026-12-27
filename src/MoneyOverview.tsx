import "./moneyScreens.css";
import { GearIcon, RefreshIcon, SearchIcon } from "./Chrome.tsx";
import type { Go } from "./Chrome.tsx";
import type { MoneyFile } from "./lib/moneyTypes.ts";
import { fmtFull } from "./lib/moneyFormat.ts";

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

const sparkPath = (v: number[]) => {
  const lo = Math.min(...v), hi = Math.max(...v), span = hi - lo || 1;
  return v.map((y, i) => `${i ? "L" : "M"}${(i / (v.length - 1)) * 100} ${46 - ((y - lo) / span) * 42}`).join(" ");
};

/** The navy hero: net worth, its 12-month change and a sparkline. */
export function MoneyOverview({ m, offline = false, through, updated, onSearch, onRefresh, onSettings, go }: { m: MoneyFile; offline?: boolean; through: string; updated?: string; onSearch: () => void; onRefresh: () => void; onSettings: () => void; go?: (g: Go) => void }) {
  const nw = m.balance_sheet.now.net_worth;
  const trend = m.net_worth?.trend ?? [];
  const chg = m.net_worth?.change_12m;
  return <div className="hero" role="group" aria-label={`Net worth ${fmtFull(nw)}`}>
    <div className="lab"><span>Net worth</span>
      <span>{offline ? "Offline copy · " : ""}{through}
        <button className="icon" onClick={(e) => { e.stopPropagation(); onSearch(); }} aria-label="Search every charge"><SearchIcon /></button>
        <button className="icon" onClick={onRefresh} aria-label="Refresh"><RefreshIcon /></button>
        <button className="icon" onClick={onSettings} aria-label="Settings"><GearIcon /></button></span></div>
    {go ? <button className="big mo-hero-big" onClick={() => go({ tab: "assets", view: "bs" })} aria-label={`Net worth ${fmtFull(nw)}. Open the balance sheet`}>{fmtFull(nw)}</button> : <div className="big">{fmtFull(nw)}</div>}
    {chg != null && <div className="chg">{chg >= 0 ? "+" : "−"}{fmtFull(Math.abs(chg))} in 12 months{nw - chg > 0 ? ` (${(Math.abs(chg) / (nw - chg) * 100).toFixed(1)}%)` : ""}</div>}
    {go && <button className="lnk hero-link" onClick={() => go({ tab: "assets", view: "bs" })}>Balance sheet and net worth forecast ›</button>}
    {updated && <div className="chg upd">{updated}</div>}
    {trend.length > 1 && <svg className="spark" viewBox="0 0 100 48" preserveAspectRatio="none" aria-hidden="true"><path d={sparkPath(trend)} vectorEffect="non-scaling-stroke" /></svg>}
  </div>;
}
