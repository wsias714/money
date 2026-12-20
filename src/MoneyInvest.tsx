import { useState } from "react";
import "./moneyScreens.css";
import type { MoneyFile } from "./lib/moneyTypes.ts";
import { fmtFull, fmtK, shortDate } from "./lib/moneyFormat.ts";
import { Bar } from "./MoneyOverview.tsx";
import { allocGroups } from "./lib/moneyEngine.ts";
import type { Go } from "./Chrome.tsx";
import { Sheet } from "./Chrome.tsx";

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

const OLD_DAYS = 45;   // a balance older than this is called out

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

/** What each business paid the household; on Invest beside the rental since 12-19. */
function Businesses({ m, go }: { m: MoneyFile; go?: (g: Go) => void }) {
  const [biz, setBiz] = useState<MoneyFile["businesses"][number] | null>(null);
  if (!m.businesses.length) return null;
  return <>
    <h2>Businesses<small>totals only</small></h2>
    <div className="card flush">{m.businesses.map((b) => <button className="mo-row tap" key={b.name} onClick={() => setBiz(b)} aria-label={`${b.name}: year to date ${fmtK(b.ytd_net)}, 12 months ${fmtK(b.net_cash_flow_12m)}. Open`}>
      <span className="mo-split"><span><span className="t">{b.name}</span><span className="meta"> · year to date {fmtK(b.ytd_net)}</span></span>
      <span className="mo-num">{fmtK(b.net_cash_flow_12m)}<span className="meta"> 12 mo</span></span></span>
    </button>)}</div>
    {biz && <BusinessSheet b={biz} m={m} onClose={() => setBiz(null)} onGo={(g) => go?.(g)} />}
  </>;
}

/** Invest: what is held, where it sits, what to check. Every figure ties to the desk's Investments tab. */
type RentalYear = NonNullable<MoneyFile["rental_books"]>["years"][number];
/** One month's payments on the income or the expense side, from the year's categories (so adjustments stay with their own side). */
const monthRows = (yr: RentalYear, month: string, income: boolean) => Object.entries(yr.categories)
  .filter(([k]) => (k === "Rents" || k === "Other income") === income)
  .flatMap(([, c]) => c.rows.filter((r) => r.d.startsWith(month)));

export function MoneyInvest({ m, go }: { m: MoneyFile; go?: (g: Go) => void }) {
  const inv = m.investments;
  const [acct, setAcct] = useState<number | null>(null);
  const [rental, setRental] = useState(false);
  const [rentalDetail, setRentalDetail] = useState<{ title: string; rows: { d: string; v: string; a: number }[] } | null>(null);
  if (!inv) return <div className="empty">Investment figures arrive with the next update from the desk.</div>;
  const cls = [...m.allocation.classes].sort((a, b) => b.value - a.value);
  const top = cls.slice(0, 8), rest = cls.slice(8).reduce((s, c) => s + c.value, 0);
  const classRows = rest > 0 ? [...top, { name: "Other", value: rest }] : top;
  const classTotal = cls.reduce((s, c) => s + c.value, 0);
  const types = allocGroups(m);
  const up = inv.change_12m >= 0;
  const checks = inv.checks ?? [], warns = checks.filter((c) => c.level === "warn"), infos = checks.filter((c) => c.level !== "warn");
  const old = (inv.accounts ?? []).filter((a) => a.days_old > OLD_DAYS);
  return <>
    {m.rental_books && m.rental_books.years.length > 0 && <>
      <button className="mo-tap-card" onClick={() => setRental(true)} aria-label="Rental property accounting. Open">
        <div className="card"><div className="mo-split"><b>Rental property</b><span className="meta">{m.rental_books.years.map((y) => y.year).join(" · ")} ›</span></div>
          <div className="meta">Income, expenses and net by year</div></div>
      </button>
      {rental && (() => {
        const open = (title: string, rows: { d: string; v: string; a: number }[]) => setRentalDetail({ title, rows });
        return <Sheet title="Rental property" onClose={() => setRental(false)}>
          <div className="card flush">
            {[...m.rental_books!.years].reverse().map((yr) => <section key={yr.year}>
              <h3>{yr.year}</h3>
              <button className="mo-row tap" onClick={() => open(`${yr.year} · Income`, Object.entries(yr.categories).filter(([k]) => k === "Rents" || k === "Other income").flatMap(([, c]) => c.rows))}><span className="t">Income</span><b className="mo-num">{fmtFull(yr.income)}</b></button>
              <button className="mo-row tap" onClick={() => open(`${yr.year} · Expenses`, Object.entries(yr.categories).filter(([k]) => k !== "Rents" && k !== "Other income").flatMap(([, c]) => c.rows))}><span className="t">Expenses</span><b className="mo-num">{fmtFull(yr.expenses)}</b></button>
              <button className="mo-row tap" onClick={() => open(`${yr.year} · Net`, yr.months.flatMap((mo) => mo.net_rows))}><span className="t">Net</span><b className="mo-num">{fmtFull(yr.net)}</b></button>
              {Object.entries(yr.categories).map(([name, c]) => <button key={name} className="mo-row tap" onClick={() => open(`${yr.year} · ${name}`, c.rows)}>
                <span className="t">{name}</span><span className="mo-num">{fmtFull(c.amount)} ›</span></button>)}
              <h3>By month</h3>
              {yr.months.map((mo) => <div key={mo.month} className="mo-step">
                <div className="mo-split"><b>{monthName(mo.month)}</b><button className="lnk" onClick={() => open(`${mo.month} · Net`, mo.net_rows)}>Net {fmtFull(mo.net)} ›</button></div>
                <div className="mo-split"><button className="lnk" onClick={() => open(`${mo.month} · Income`, monthRows(yr, mo.month, true))}>Income {fmtFull(mo.income)} ›</button>
                  <button className="lnk" onClick={() => open(`${mo.month} · Expenses`, monthRows(yr, mo.month, false))}>Expenses {fmtFull(mo.expenses)} ›</button></div>
              </div>)}
            </section>)}
            <p className="note">Same figures as the desk's rental books: mortgage interest without principal, property tax and capital costs spread by month.</p>
          </div>
          {rentalDetail && <Sheet title={rentalDetail.title} onClose={() => setRentalDetail(null)}>
            <div className="card flush">
              {rentalDetail.rows.map((r, i) => <div className="mo-row" key={`${r.d}-${i}`}><span><span className="t">{r.v}</span><span className="meta"> · {shortDate(r.d)}</span></span><b className="mo-num">{fmtFull(r.a)}</b></div>)}
              <div className="mo-row"><b>Total</b><b className="mo-num">{fmtFull(rentalDetail.rows.reduce((s, r) => s + r.a, 0))}</b></div>
            </div>
          </Sheet>}
        </Sheet>;
      })()}
    </>}
    <Businesses m={m} go={go} />
    <div className="mo-tiles t2">
      <div className="mo-tile"><span>Total invested</span><b>{big(inv.total)}</b><em>brokerage, 401(k), IRA, UTMA, RSUs</em></div>
      <div className="mo-tile"><span>12-month change</span><b className={up ? "up" : "down"}>{up ? "+" : "\u2212"}{fmtK(Math.abs(inv.change_12m))}</b><em>{(Math.abs(inv.change_pct) * 100).toFixed(1)}%, includes contributions</em></div>
      <div className="mo-tile"><span>Tax-advantaged, year to date</span><b>{fmtK(inv.tax_advantaged_ytd)}</b><em>contributions detected</em></div>
      <button className="mo-tile tap" onClick={() => go?.({ tab: "spending", flow: "invest" })} aria-label={`Investment income: ${fmtK(inv.dividends_ytd)} year to date. Open the breakdown and the estimate`}><span>Dividends, year to date</span><b>{fmtK(inv.dividends_ytd)}</b><em>brokerage; estimate and breakdown ›</em></button>
      {inv.fees_year != null && <div className="mo-tile"><span>Fund fees a year</span><b>{fmtK(inv.fees_year)}</b><em>{Math.round(inv.fees_covered_pct ?? 0)}% of holdings priced</em></div>}
      {inv.idle_cash != null && <div className="mo-tile"><span>Idle cash in accounts</span><b>{fmtK(inv.idle_cash)}</b><em>sweep and cash positions</em></div>}
    </div>

    {warns.length > 0 && <>
      <h2>Worth a look<small>{warns.length} to check</small></h2>
      <div className="card flush">{warns.map((c, i) => <div className="mo-ins" key={`${c.kind}-${i}`}>
        <span className="chip warn">{c.kind === "data" ? "Data" : c.kind === "cash" ? "Cash" : c.kind === "concentration" ? "Concentration" : "Check"}</span>
        <span className="tx">{c.text}</span></div>)}</div>
    </>}

    {inv.trend.length > 1 && <>
      <h2>Balance trend<small>{inv.trend.length} months</small></h2>
      <div className="card flush"><Trend labels={inv.trend_labels} values={inv.trend} />
        <div className="mo-split meta"><span>{fmtFull(inv.trend[inv.trend.length - 1])} now</span><span>{monthName(inv.trend_labels[0])}: {fmtFull(inv.trend[0])}</span></div></div>
    </>}

    {(inv.accounts?.length ?? 0) > 0 && <>
      <h2>Accounts<small>{inv.accounts!.length}{old.length ? `, ${old.length} out of date` : ""}</small></h2>
      <div className="card flush">{inv.accounts!.map((a, i) => <button className="mo-row tap" key={`${a.kind}-${a.n}-${i}`} onClick={() => setAcct(i)} aria-label={`${a.kind} ${a.n}: ${fmtK(a.value)}. Open`}>
        <span className="mo-split"><span><span className="t">{a.kind === "UTMA" ? "UTMA (custodial)" : a.kind}{a.of > 1 ? ` ${a.n}` : ""}</span>
          {a.days_old > OLD_DAYS && <span className="chip warn">{a.statement ? "statement" : "balance"} {a.days_old} days old</span>}
          {a.cash_pct >= 5 && <span className="meta"> {a.cash_pct.toFixed(0)}% cash</span>}</span>
        <span className="mo-num">{fmtK(a.value)}</span></span>
      </button>)}</div>
      {acct != null && inv.accounts![acct] && (() => {
        const a = inv.accounts![acct], paid = m.investment_income?.accounts.find((x) => x.kind === a.kind && x.n === a.n);
        const nm = `${a.kind === "UTMA" ? "UTMA (custodial)" : a.kind}${a.of > 1 ? ` ${a.n}` : ""}`;
        return <Sheet title={nm} onClose={() => setAcct(null)}>
          <div className="card flush">
            <div className="mo-row"><span className="t">Value</span><b className="mo-num">{fmtFull(a.value)}</b></div>
            <div className="mo-row"><span className="t">Share of everything invested</span><span className="mo-num">{inv.total > 0 ? ((a.value / inv.total) * 100).toFixed(1) : "0"}%</span></div>
            <div className="mo-row"><span className="t">{a.statement ? "Statement" : "Balance"} as of</span><span className="mo-num">{a.days_old} days ago{a.days_old > OLD_DAYS ? " (old)" : ""}</span></div>
            <div className="mo-row"><span className="t">Held in cash</span><span className="mo-num">{a.cash_pct.toFixed(1)}%</span></div>
            {paid && <div className="mo-row"><span className="t">Paid out, last 12 months<span className="meta"> {(paid.yield * 100).toFixed(1)}% of its value</span></span><span className="mo-num">{fmtFull(paid.t12)}</span></div>}
          </div>
          {a.stale && <p className="note">The desk calls this balance stale. Refresh it from the account's latest statement.</p>}
          <div className="row">{paid && <button onClick={() => { setAcct(null); go?.({ tab: "spending", flow: "invest" }); }}>Its income, month by month ›</button>}<button onClick={() => { setAcct(null); go?.({ tab: "plan", sub: "nw" }); }}>On the balance sheet ›</button></div>
        </Sheet>;
      })()}
      {inv.accounts!.some((a) => a.kind === "UTMA") && <p className="note">UTMA accounts are the children's (custodial). They are counted in net worth.</p>}
    </>}

    {(inv.groups?.length ?? 0) > 0 && <><h2>How it is taxed</h2><Holdings rows={inv.groups!} total={inv.groups!.reduce((s, g) => s + g.value, 0)} /></>}
    {types.length > 0 && <><h2>What you hold<small>by type, tap for targets</small></h2>
      <button className="mo-tap-card" onClick={() => go?.({ tab: "plan", sub: "mix" })} aria-label="Open Mix, where you set targets"><Holdings rows={types} total={classTotal} /></button></>}
    {classRows.length > 0 && <><h2>{types.length ? "By asset class" : "What you hold"}<small>{types.length ? "the biggest" : "by asset class"}</small></h2><Holdings rows={classRows} total={classTotal} /></>}

    {(inv.funds?.length ?? 0) > 0 && <>
      <h2>Biggest holdings<small>share of the total</small></h2>
      <div className="card flush">{inv.funds!.map((f) => <div className="mo-row" key={f.fund}>
        <span><span className="t">{f.fund}</span><span className="meta"> {f.asset_class}</span></span>
        <span className="mo-num">{fmtK(f.value)} <small>{f.pct.toFixed(1)}%</small></span>
      </div>)}</div>
    </>}

    {(inv.managers?.length ?? 0) > 0 && <><h2>By fund company</h2>
      <Holdings rows={inv.managers!.map((x) => ({ name: x.name, value: x.value }))} total={(inv.groups ?? []).reduce((s, g) => s + g.value, 0) || inv.total} /></>}

    {infos.length > 0 && <details className="more"><summary>Notes from the desk ({infos.length})</summary>
      <div className="card flush">{infos.map((c, i) => <div className="mo-ins" key={`${c.kind}-${i}`}><span className="tx">{c.text}</span></div>)}</div>
    </details>}
    <p className="note">Same figures as the desk's Investments tab{inv.as_of ? `, holdings as of ${shortDate(inv.as_of)}` : ""}. Statement-based accounts (the NCPT 401(k) and the RSUs) are only as current as their last statement.</p>
  </>;
}
