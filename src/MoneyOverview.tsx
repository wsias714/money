import { useState } from "react";
import "./moneyScreens.css";
import { GearIcon, RefreshIcon, Sheet } from "./Chrome.tsx";
import type { Go } from "./Chrome.tsx";
import type { Insight, MoneyFile, PlanState } from "./lib/moneyTypes.ts";
import { recentPlans, weekly, assume, simulate } from "./lib/moneyEngine.ts";
import { CashChart } from "./MoneyPlan.tsx";
import { shortDate, fmtFull, fmtK, freeToPlan, investmentsToCheck, savedSpent, taxRoomUnused, vsUsual } from "./lib/moneyFormat.ts";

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

const Tile = ({ label, value, sub, bad = false, go }: { label: string; value: string; sub: string; bad?: boolean; go?: () => void }) => go
  ? <button className={`mo-tile tap${bad ? " bad" : ""}`} onClick={go} aria-label={`${label}: ${value}, ${sub}. Open details`}><span>{label}</span><b>{value}</b><em>{sub}</em></button>
  : <div className={`mo-tile${bad ? " bad" : ""}`} role="group" aria-label={`${label}: ${value}, ${sub}`}><span>{label}</span><b>{value}</b><em>{sub}</em></div>;

/** Where a desk insight sends you: the screen the desk named, else the one that explains its id. */
const insightGo = (x: Insight): Go | null => {
  const tab = x.go_tab === "spending" || x.go_tab === "plan" || x.go_tab === "invest" || x.go_tab === "activity" || x.go_tab === "overview" ? x.go_tab : null;
  if (!tab) return null;
  const sub = x.go_sub === "spend" || x.go_sub === "bal" || x.go_sub === "tax" || x.go_sub === "mix" || x.go_sub === "out" ? x.go_sub : undefined;
  return { tab, sub, cat: x.go_cat };
};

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
export function MoneyOverview({ m, offline = false, through, updated, onRefresh, onSettings, go }: { m: MoneyFile; offline?: boolean; through: string; updated?: string; onRefresh: () => void; onSettings: () => void; go?: (g: Go) => void }) {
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
    {go && <button className="lnk hero-link" onClick={() => go({ tab: "plan", sub: "nw" })}>Balance sheet and net worth forecast ›</button>}
    {updated && <div className="chg upd">{updated}</div>}
    {trend.length > 1 && <svg className="spark" viewBox="0 0 100 48" preserveAspectRatio="none" aria-hidden="true"><path d={sparkPath(trend)} vectorEffect="non-scaling-stroke" /></svg>}
  </div>;
}

/** A business, by what it paid the household each month (the household's own view of it; the business's books stay in its app). */
function BusinessSheet({ b, m, onClose, onGo }: { b: MoneyFile["businesses"][number]; m: MoneyFile; onClose: () => void; onGo: (g: Go) => void }) {
  const key = /ncpt/i.test(b.name) ? "ncpt" : /awt/i.test(b.name) ? "awt" : null;
  const rows = (m.monthly ?? []).map((r) => ({ month: r.month, v: key ? r[key] : 0 }));
  const max = Math.max(1, ...rows.map((r) => r.v));
  const label = (ym: string) => new Date(`${ym}-01T00:00:00`).toLocaleDateString("en-US", { month: "long", year: "numeric" });
  return <Sheet title={b.name} onClose={onClose}>
    <div className="card flush">
      <div className="mo-row"><span className="t">Net cash flow, year to date</span><span className="mo-num">{fmtFull(b.ytd_net)}</span></div>
      <div className="mo-row"><span className="t">Net cash flow, last 12 months</span><b className="mo-num">{fmtFull(b.net_cash_flow_12m)}</b></div>
    </div>
    {key && rows.length > 0 && <><h2>{key === "ncpt" ? "Paid to the household" : "Rental, net to the household"}<small>tap a month</small></h2>
      <div className="card flush">{rows.map((r) => <button key={r.month} className="mo-step tap" onClick={() => { onClose(); onGo({ tab: "spending", flow: "flow", month: r.month }); }} aria-label={`${label(r.month)}: ${fmtFull(r.v)}. Open the month`}>
        <div className="mo-split"><span>{label(r.month)}</span><span className="mo-num">{fmtFull(r.v)}</span></div>
        <Bar value={r.v} max={max} label={`${label(r.month)} ${fmtFull(r.v)}`} /></button>)}</div></>}
    <p className="note">{key === "ncpt" ? "Totals only: the practice's transactions stay in the NCPT accounting app." : "Defined by the AWT books: rent less costs, mortgage interest only, property tax spread over the year, capital items depreciated."}</p>
  </Sheet>;
}

/** Overview below the hero: tiles, insights and business totals. Bills live in Activity. */
export function MoneyOverviewBody({ m, file, plan, reviewCount, onGo }: { m: MoneyFile; file: MoneyFile; plan: PlanState | null | undefined; reviewCount: number; onGo: (g: Go) => void }) {
  const [biz, setBiz] = useState<MoneyFile["businesses"][number] | null>(null);
  const [saved, spent] = savedSpent(m);
  const sr12 = m.savings_review?.measures.t12?.total ? m.savings_review.measures.t12 : undefined;   // an older data file has no `total` rates: fall back to the old tile   // the headline: saved of total compensation before tax (desk src/savings_review.py), 12-09
  const free = freeToPlan(m);
  const inv = investmentsToCheck(m);
  const flow = m.top_line["3m"].without_lumps;   // the same monthly averages the Spending tab shows
  const above = m.trends.filter((r) => r.usual30 > 0 && vsUsual(r.d30, r.usual30, assume(m).usual).state === "above" && r.d30 - r.usual30 >= 100).sort((a, b) => b.d30 / b.usual30 - a.d30 / a.usual30).slice(0, 3);
  const cash = plan ? simulate(file, plan).slice(0, 12) : [];
  const below = cash.filter((r) => r.cash < m.floor).length;
  return <>
    <div className="mo-tiles">
      {sr12
        ? <Tile label="Saved of total pay, 12 months" value={`${Math.round(sr12.total.rate * 100)}%`} sub={`${Math.round((m.savings_review!.measures.typical.total.rate) * 100)}% in typical months · spent ${Math.round(sr12.spend_total * 100)}%, taxes ${Math.round(sr12.tax_total * 100)}%`} go={() => onGo({ tab: "spending", flow: "rate" })} />
        : <Tile label={`Saved vs spent, ${m.year.label}`} value={`${saved} / ${spent}`} sub="of regular after-tax pay, year to date and what is due this month" go={() => onGo({ tab: "spending" })} />}
      <Tile label={`Free to plan, ${m.year.label}`} value={fmtK(free)} sub={free < 0 ? "regular pay does not cover it" : `of regular pay, saving ${m.plan.target}% of total compensation`} bad={free < 0} go={() => onGo({ tab: "plan", sub: "spend" })} />
      <Tile label="Tax room unused" value={fmtK(taxRoomUnused(m))} sub={`${m.tax.room.length} accounts`} go={() => onGo({ tab: "plan", sub: "tax" })} />
      <Tile label="Investments to check" value={String(inv.count)} sub="off target or idle cash" bad={inv.count > 0} go={() => onGo({ tab: "invest" })} />
    </div>

    {recentPlans(m, new Date()).length > 0 && <>
      <h2>Updated plans<small>last 3 days</small></h2>
      <div className="card flush">{recentPlans(m, new Date()).map((p) => <button className="mo-ins tap" key={p.id} onClick={() => onGo({ tab: "plan", sub: "out" })}>
        <span className="ti">{p.name}</span>
        <span className="tx">{fmtK(p.lines.reduce((s, x) => s + (x.in ? 0 : x.remaining), 0))} to pay · {p.status === "idea" ? "idea, not counted yet" : p.status} · updated {shortDate(p.updated_at)}</span>
        <span className="go">See on Outlook ›</span></button>)}</div>
    </>}

    <h2>Insights{m.insights.length > 3 && <small>3 of {m.insights.length}, new each Monday</small>}</h2>
    {m.insights.length ? <div className="card flush">{weekly(m.insights, new Date()).map((x) => {
      const t = TONE[x.tone] ?? TONE.info;
      const [title, text] = split(x);
      const g = insightGo(x);
      const body = <><span className={`chip ${t.cls}`}><span aria-hidden="true">{t.icon} </span>{t.word}</span>
        <span className="ti">{title}</span>{text && <span className="tx">{text}</span>}{g && <span className="go">See details ›</span>}</>;
      return g ? <button className="mo-ins tap" key={x.id} onClick={() => onGo(g)}>{body}</button> : <div className="mo-ins" key={x.id}>{body}</div>;
    })}</div> : <div className="empty">No insights today.</div>}

    <h2>Monthly average<small>last 3 full months, typical month (third paychecks and bonuses left out)</small></h2>
    <div className="mo-tiles t3">
      <Tile label="After-tax income" value={fmtK(flow.gross - flow.taxes)} sub="a month, including business and taxable investment income" go={() => onGo({ tab: "spending", flow: "flow" })} />
      <Tile label="Spending" value={fmtK(flow.needs + flow.discretionary)} sub="a month, all personal" go={() => onGo({ tab: "spending", flow: "flow" })} />
      <Tile label="Left after spending" value={fmtK(flow.gross - flow.taxes - flow.needs - flow.discretionary)} sub="before 401(k)/HSA, health premiums and mortgage principal are taken off" go={() => onGo({ tab: "spending", flow: "flow" })} />
    </div>

    {m.businesses.length > 0 && <>
      <h2>Businesses<small>totals only</small></h2>
      <div className="card flush">{m.businesses.map((b) => <button className="mo-row tap" key={b.name} onClick={() => setBiz(b)} aria-label={`${b.name}: year to date ${fmtK(b.ytd_net)}, 12 months ${fmtK(b.net_cash_flow_12m)}. Open`}>
        <span className="mo-split"><span><span className="t">{b.name}</span><span className="meta"> · year to date {fmtK(b.ytd_net)}</span></span>
        <span className="mo-num">{fmtK(b.net_cash_flow_12m)}<span className="meta"> 12 mo</span></span></span>
      </button>)}</div>
      {biz && <BusinessSheet b={biz} m={m} onClose={() => setBiz(null)} onGo={onGo} />}
    </>}

    {above.length > 0 && <>
      <h2>Running above usual<button className="lnk" onClick={() => onGo({ tab: "spending" })}>All spending</button></h2>
      <div className="card flush">{above.map((r) => <button className="mo-step tap" key={r.name} onClick={() => onGo({ tab: "spending", cat: r.name })}>
        <div className="mo-split"><span className="t">{r.name}</span><span className="mo-num">{fmtFull(r.d30)}</span></div>
        <Bar value={r.d30} max={Math.max(r.d30, r.usual30)} tone="warn" ticks={[(r.usual30 / Math.max(r.d30, r.usual30)) * 100]} label={`${r.name}: ${fmtFull(r.d30)} in 30 days, usual ${fmtFull(r.usual30)}`} />
        <div className="mo-split"><span className="meta">usual {fmtFull(r.usual30)}</span><span className="chip warn">▲ {Math.round((r.d30 / r.usual30 - 1) * 100)}% above</span></div>
      </button>)}</div>
    </>}

    {cash.length > 1 && <>
      <h2>Cash flow ahead<button className="lnk" onClick={() => onGo({ tab: "plan", sub: "out" })}>Plan</button></h2>
      <div className="card">
        <CashChart rows={cash} floor={m.floor} ceiling={m.ceiling} />
        <div className="meta">{below ? <span className="chip bad">{below} months below your {fmtK(m.floor)} floor</span> : <span className="chip ok">No months below floor</span>}</div>
      </div>
    </>}

    <h2>Needs a look</h2>
    <button className="card nav-card" onClick={() => onGo({ tab: "activity" })}>
      <span><b>{reviewCount ? `${reviewCount} charge${reviewCount === 1 ? "" : "s"} to review` : "Nothing to review"}</b>
        <span className="meta">{reviewCount ? "new merchants, large charges, possible duplicates" : "new merchants and large charges show up here"}</span></span>
      <span aria-hidden="true">›</span>
    </button>
    <p className="note">Household totals include NCPT, as on the desk. NCPT shows totals only; its transactions stay on the desk.</p>
  </>;
}
