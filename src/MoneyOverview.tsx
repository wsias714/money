import "./moneyScreens.css";
import type { Insight, MoneyFile } from "./lib/moneyTypes.ts";
import { cashState, fmtK, freeToPlan, headerLine, investmentsToCheck, savedSpent, shortDate, taxRoomUnused } from "./lib/moneyFormat.ts";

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

/** Overview: scorecard, insights, upcoming bills, cash against the floor and ceiling, business totals. */
export function MoneyOverview({ m, offline = false }: { m: MoneyFile; offline?: boolean }) {
  const [saved, spent] = savedSpent(m);
  const free = freeToPlan(m);
  const inv = investmentsToCheck(m);
  const cash = cashState(m);
  const cashMax = Math.max(m.ceiling * 1.2, m.cash_now, 1);
  const cashText = cash === "below" ? `▼ Below floor by ${fmtK(m.floor - m.cash_now)}` : cash === "above" ? `▲ Above ceiling by ${fmtK(m.cash_now - m.ceiling)}` : "● Between floor and ceiling";
  return <>
    <div className="mo-head">
      <span>{headerLine(m.data_through, m.built_at)}</span>
      {offline && <span className="chip mo-offline">Offline copy</span>}
    </div>

    <div className="mo-tiles">
      <Tile label={`Saved vs spent, ${m.year.label}`} value={`${saved} / ${spent}`} sub="saved / spent, after tax, incl. what is due this month" />
      <Tile label={`Free to plan, ${m.year.label}`} value={fmtK(free)} sub={free < 0 ? "▼ plans are over budget" : `at a ${m.plan.target}% savings rate`} bad={free < 0} />
      <Tile label="Tax room unused" value={fmtK(taxRoomUnused(m))} sub={`${m.tax.room.length} accounts`} />
      <Tile label="Investments to check" value={String(inv.count)} sub="off target or idle cash" bad={inv.count > 0} />
    </div>

    <h2>Insights</h2>
    {m.insights.length ? <div className="card">{m.insights.map((x) => {
      const t = TONE[x.tone] ?? TONE.info;
      return <div className="mo-ins" key={x.id}><span className={`chip ${t.cls}`}><span aria-hidden="true">{t.icon} </span>{t.word}</span><span>{x.text}</span></div>;
    })}</div> : <div className="empty">No insights today.</div>}

    <h2>Upcoming bills</h2>
    {m.bills.length ? <div className="card">{m.bills.map((b, i) => <div className="mo-row" key={`${b.date}-${b.name}-${i}`}>
      <span><span className="t">{b.name}</span><span className="meta"> · {shortDate(b.date)} · {b.kind}</span></span>
      <span className="mo-num">{fmtK(b.amount)}</span>
    </div>)}</div> : <div className="empty">No bills coming up.</div>}

    <h2>Cash</h2>
    <div className="card">
      <div className="mo-split"><span className="t">Cash now</span><span className="mo-num t">{fmtK(m.cash_now)}</span></div>
      <Bar value={m.cash_now} max={cashMax} tone={cash === "below" ? "bad" : cash === "above" ? "warn" : "ok"} ticks={[m.floor, m.ceiling]} tall
        label={`Cash ${fmtK(m.cash_now)}, floor ${fmtK(m.floor)}, ceiling ${fmtK(m.ceiling)}`} />
      <div className="mo-split meta"><span>Floor {fmtK(m.floor)}</span><span>Ceiling {fmtK(m.ceiling)}</span></div>
      <div className={`meta ${cash === "below" ? "bad" : cash === "above" ? "warn" : "ok"}`}>{cashText}</div>
    </div>

    {m.businesses.length > 0 && <>
      <h2>Businesses</h2>
      <div className="card">{m.businesses.map((b) => <div className="mo-row" key={b.name}>
        <span><span className="t">{b.name}</span><span className="meta"> · year to date net {fmtK(b.ytd_net)}</span></span>
        <span className="mo-num" aria-label={`${b.name} net cash flow, 12 months, ${fmtK(b.net_cash_flow_12m)}`}>{fmtK(b.net_cash_flow_12m)}<span className="meta"> 12 mo</span></span>
      </div>)}</div>
      <p className="note">Business figures are totals only.</p>
    </>}
  </>;
}
