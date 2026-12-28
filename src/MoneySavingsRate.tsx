/* Savings and spending rates, in full (Wade 12-08). The headline rate is an accounting figure, not a cash-flow one: property tax is spread over the
   year, purchases are depreciated, mortgage principal and escrow are taken out of spending, 401(k) and HSA saving is taken from pay before it is
   deposited. This page states the rate three ways with each numerator and denominator, lists the statement behind it, and walks the statement back
   to cash flow line by line. The desk builds it (tiller-cashflow src/savings_review.py); nothing is computed here but percentages. */
import { catClass } from "./lib/catColor.ts";
import { choicesAreSpendingLines, splitDetail } from "./lib/moneySplit.ts";
import { useState } from "react";
import "./MoneyFlow.css";
import type { MoneyFile, SavingsReview, SrLine, SrRates } from "./lib/moneyTypes.ts";
import type { Go } from "./Chrome.tsx";
import { Fold, Why } from "./Fold.tsx";
import { savingsWindow } from "./lib/homeView.ts";
import { paySplit } from "./lib/pictures.ts";
import "./pictures.css";
import { Sheet } from "./Chrome.tsx";
import { ChargeLine } from "./SpendDrill.tsx";
import { fmtFull, fmtK } from "./lib/moneyFormat.ts";
import { monthLabel } from "./lib/moneyEngine.ts";

const pct = (v: number, d = 0) => `${(v * 100).toFixed(d)}%`;
type Basis = "typical" | "t12";
type Which = "total" | "aftertax" | "spendable";

function Seg<T extends string>({ label, value, set, opts }: { label: string; value: T; set: (v: T) => void; opts: [T, string][] }) {
  return <div className="mo-seg" role="group" aria-label={label}>{opts.map(([v, t]) => <button key={v} className={value === v ? "on" : ""} aria-pressed={value === v} onClick={() => set(v)}>{t}</button>)}</div>;
}

const MEASURES: { id: Which; title: string; short: string; how: (r: SrRates, sr: SavingsReview) => string }[] = [
  { id: "total", title: "Saved, of total compensation", short: "The headline: everything set aside, of everything earned for the work, before tax",
    how: (r, sr) => `${fmtFull(r.total.num)} saved of ${fmtFull(r.total.den)} total compensation. Total compensation is gross income plus the employer's 401(k) and HSA deposits (${fmtFull(sr.employer)} a year, accrued monthly although the 401(k) lands in one January deposit)${sr.ltip_award ? ` and the LTIP awards earned (${fmtFull(sr.ltip_award)}: a receivable until they pay out)` : ""}, less the mortgage principal. Saved is what is left of spendable pay, plus the 401(k) and HSA taken from pay, Julie's 401(k) from NCPT, reinvested income from the taxable accounts and the employer deposits${sr.ltip_award ? " and the LTIP awards" : ""}. Taxes (${pct(r.tax_total)}), spending (${pct(r.spend_total)}) and saving (${pct(r.total.rate)}) add up to all of it. Mortgage principal (${fmtFull(sr.principal)}) is neutral: a liability becomes an asset, so it is in neither saved nor the total; the interest stays a housing need. Growth inside the 401(k)s and IRAs is not counted; money going in is.` },
  { id: "aftertax", title: "Saved, of pay after tax", short: "The same saved dollars, against what is left once tax is paid",
    how: (r) => `${fmtFull(r.aftertax.num)} saved of ${fmtFull(r.aftertax.den)} after tax. Taxes come off the total first, so the rate reads higher: ${pct(r.spend_aftertax)} of it is spent.` },
  { id: "spendable", title: "Kept, of spendable pay", short: "Cash view: what is left of what could have been spent",
    how: (r) => `${fmtFull(r.spendable.num)} kept of ${fmtFull(r.spendable.den)} spendable pay (the paychecks' deposits and the businesses' pay-out, after tax and after the 401(k), HSA and health premiums, principal neutral). Nothing taken from pay before deposit is in it, so it is the strictest view.` },
];

const KIND_CHIP: Record<string, string> = { equity: "equity", timing: "timing", other: "netting" };

/** Where a statement line leads. */
function lineTarget(k: string, go?: (g: Go) => void, flow?: () => void): (() => void) | null {
  if (k === "wages" || k === "ncpt" || k === "awt" || k === "gross" || k === "needs" || k === "disc" || k === "spendable" || k === "kept") return flow ?? null;
  if (k === "invest") return go ? () => go({ tab: "spending", flow: "invest" }) : null;
  if (k === "taxes" || k === "pretax" || k === "health") return go ? () => go({ tab: "plan", sub: "tax" }) : null;
  return null;
}

function RateChart({ sr, sel, pick }: { sr: SavingsReview; sel: string | null; pick: (m: string) => void }) {
  const rows = sr.monthly, W = 340, H = 150, L = 34, R = 336, T = 8, B = 124, step = (R - L) / rows.length, bw = Math.max(6, step - 5);
  const hi = Math.min(1, Math.max(0.3, ...rows.map((r) => r.rate))), lo = Math.min(0, ...rows.map((r) => r.rate));
  const y = (v: number) => B - ((B - T) * (v - lo)) / (hi - lo);
  return <svg className="fl-chart" viewBox={`0 0 ${W} ${H}`} role="group" aria-label="Saved of total compensation, by month. Tap a month.">
    {[lo, 0, hi].filter((v, i, a) => a.indexOf(v) === i).map((v) => <g key={v}><line className="grid" x1={L} x2={R} y1={y(v)} y2={y(v)} /><text x={L - 5} y={y(v) + 3} textAnchor="end">{pct(v)}</text></g>)}
    {rows.map((r, i) => {
      const x = L + i * step + (step - bw) / 2, on = sel === r.month, v = Math.max(lo, Math.min(hi, r.rate));
      return <g key={r.month} className={`fl-col${on ? " on" : ""}${sel && !on ? " dim" : ""}`} role="button" tabIndex={0} aria-pressed={on}
        aria-label={`${monthLabel(r.month)}: saved ${pct(r.rate)} of total compensation${r.lump ? ", a one-off pay month" : ""}`} onClick={() => pick(r.month)}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(r.month); } }}>
        <rect className="hit" x={L + i * step} y={T} width={step} height={B - T + 20} />
        {on && <rect className="selbg" x={L + i * step + 0.5} y={T} width={step - 1} height={B - T} />}
        <rect className={r.lump ? "fl-kept" : "fl-pay"} x={x} y={Math.min(y(v), y(0))} width={bw} height={Math.max(1, Math.abs(y(0) - y(v)))} />
        <text className="mon" x={L + i * step + step / 2} y={B + 14} textAnchor="middle">{monthLabel(r.month).slice(0, 1)}</text>
      </g>;
    })}
  </svg>;
}

/** An average month of the last three as one strip: saved, spent, promised, with a tick where the savings target is. */
function Split({ m }: { m: MoneyFile }) {
  const p = paySplit(m, m.plan.target);
  if (!p) return null;
  const whole = Math.max(p.total, p.saved + p.spent + p.promised), part = (v: number) => `${(Math.max(0, v) / whole) * 100}%`, gap = p.saved - p.target;
  const parts: [string, string, number][] = [["ps-saved", "Saved", p.saved], ["ps-spent", p.byNeeds ? "Spent by choice" : "Spent", p.spent], ["ps-promised", p.byNeeds ? "Promised: taxes and needs" : "Taxes", p.promised]];
  return <>
    <div className="ps-strip" role="img" aria-label={`An average month: ${parts.map(([, n, v]) => `${n} ${fmtK(v)}`).join(", ")}; the ${m.plan.target}% target is ${fmtK(p.target)}`}>
      {parts.map(([cls, n, v]) => <i key={n} className={cls} style={{ width: part(v) }} />)}
      <span className="ps-tick" style={{ left: part(p.target) }} />
    </div>
    <span className="meta block">An average month. The tick is your {m.plan.target}% target: saved is {fmtK(Math.abs(gap))} {gap >= 0 ? "past it" : "short of it"}.</span>
    {parts.map(([cls, n, v]) => <div className="ps-key" key={n}><span><i className={cls} />{n}</span><span className="mo-num">{fmtK(v)}</span></div>)}
  </>;
}

export function SavingsRatePage({ m, go, openFlow }: { m: MoneyFile; go?: (g: Go) => void; openFlow?: () => void }) {
  const sr = m.savings_review;
  const [basis, setBasis] = useState<Basis>("t12");
  const [open, setOpen] = useState<Which>("total");
  const [sel, setSel] = useState<string | null>(null);
  const [line, setLine] = useState<SrLine | null>(null);
  if (!sr) return <div className="empty">The savings figures are not in this file yet. They come with the next desk export.</div>;
  const r = sr.measures[basis], statementGross = sr.statement.find((s) => s.k === "gross")?.amt ?? 1;
  const month = sel ? sr.monthly.find((x) => x.month === sel) : null;
  const k = sr.cash, s = savingsWindow(sr.monthly);
  return <>
    {s && <div className="card">
      <span className="mo-split"><b className="mo-rate">{Math.round(s.rate3 * 100)}%</b><span className="meta">{Math.round(s.rate12 * 100)}% over 12 months</span></span>
      <span className="meta block">Saved of total pay, last 3 full months.</span>
      <Split m={m} />
    </div>}
    <h2 id="sr-months">Month by month<small>saved of total compensation · tap a month</small></h2>
    <div className="card flush">
      <RateChart sr={sr} sel={sel} pick={(mo) => setSel(sel === mo ? null : mo)} />
      {month && <div className="mo-split fl-read"><span>{monthLabel(month.month)}{month.lump ? " · one-off pay" : ""}</span><span className="mo-num">{pct(month.rate, 1)} <small>{fmtK(month.saved)} of {fmtK(month.den)}</small></span></div>}
      <Why>Dashed bars are months with a bonus, LTIP or third paycheck. Negative months are a tax payment or a large bill landing, not a change in habit.</Why>
    </div>

    <Fold title="Other ways to count it" sub="typical months, after tax, spendable pay">
    <Seg label="Months counted" value={basis} set={setBasis} opts={[["t12", "All 12 months"], ["typical", `Typical months (${sr.measures.typical_months})`]]} />
    <div className="mo-tiles t2">
      <button className={`mo-tile tap${open === "total" ? " on" : ""}`} onClick={() => setOpen("total")} aria-pressed={open === "total"} aria-label={`Saved of total compensation: ${pct(r.total.rate)}. Show how`}>
        <span>Saved of total pay</span><b>{pct(r.total.rate)}</b><em>{fmtK(r.total.num)} of {fmtK(r.total.den)}, before tax</em></button>
      <div className="mo-tile"><span>Spent · taxes</span><b>{pct(r.spend_total)}</b><em>spent, and {pct(r.tax_total)} to taxes</em></div>
    </div>
    <div className="mo-tiles t2">
      {MEASURES.slice(1).map((x) => <button key={x.id} className={`mo-tile tap${open === x.id ? " on" : ""}`} onClick={() => setOpen(x.id)} aria-pressed={open === x.id} aria-label={`${x.title}: ${pct(r[x.id].rate)}. Show how`}>
        <span>{x.id === "aftertax" ? "Of pay after tax" : "Of spendable pay"}</span><b>{pct(r[x.id].rate)}</b><em>{fmtK(r[x.id].num)} of {fmtK(r[x.id].den)}</em></button>)}
    </div>
    {MEASURES.filter((x) => x.id === open).map((x) => <div className="card" key={x.id}><div className="mo-split"><span><b>{x.title}</b></span><span className="mo-num">{pct(r[x.id].rate, 1)}</span></div>
      <p className="note">{x.short}. {x.how(r, sr)}</p></div>)}
    <Why>{basis === "typical" ? `Typical months leave out the ${12 - sr.measures.typical_months} months with a bonus, an LTIP payment or a third paycheck, so this is the habit.` : "All 12 months include every bonus, LTIP payment and third paycheck, so one-off pay lifts it."} The 12-month rate is the year as it happened: see the one-offs below before reading it as a habit.</Why>

    </Fold>
      <Fold title="The statement behind it" sub="last 12 months, line by line">
    <div className="card flush">{sr.statement.map((s) => {
      const body = <div className={`mo-split${s.kind === "sum" ? " sum" : ""}`}><span>{s.kind === "sum" ? <b>{s.label}</b> : s.label}</span><span className="mo-num">{s.kind === "out" ? "−" : s.kind === "saved" ? "↳ " : ""}{fmtFull(s.amt)} <small>{pct(s.amt / statementGross)}</small></span></div>;
      return <button key={s.k} className="mo-step tap" onClick={() => setLine(s)} aria-label={`${s.label}: what it is`}>{body}</button>;
    })}</div>
    <Why>Percentages are of gross income. Tap a line for what it counts and where it leads.</Why>
      </Fold>
    {sr.total_pay && <>
      <Fold title="What the headline is measured against" sub="total pay, before tax">
      <div className="card flush">{sr.total_pay.map((p) => <div key={p.k} className="mo-step">
        <div className={`mo-split${p.kind === "sum" ? " sum" : ""}`}><span>{p.kind === "sum" ? <b>{p.label}</b> : p.label}{p.kind === "neutral" && <span className="chip">neutral</span>}</span>
          <span className="mo-num">{p.kind === "out" || p.kind === "neutral" ? "−" : ""}{fmtFull(p.amt)}</span></div>
        {p.note && <p className="note sm">{p.note}</p>}</div>)}</div>
      </Fold>
    </>}

    {sr.saved_parts && <>
      <Fold title="What the saved money is" sub="retirement, taxable, employer">
      <div className="card flush">{sr.saved_parts.map((p, i) => <div key={i} className="mo-step">
        <div className={`mo-split${p.kind === "sum" ? " sum" : ""}`}><span>{p.kind === "sum" ? <b>{p.label}</b> : p.label}{p.kind === "retirement" && <span className="chip">retirement</span>}{p.kind === "equity" && <span className="chip">neutral</span>}{p.kind === "accrued" && <span className="chip">employer</span>}</span>
          <span className="mo-num">{fmtFull(p.amt)}</span></div>
        {p.note && <p className="note sm">{p.note}</p>}</div>)}</div>
      </Fold>
    </>}

    {sr.tie_out && <>
      <Fold title="Does it tie to the accounts?" sub="saved, walked to the change in net worth">
      <div className="card flush">{sr.tie_out.walk.map((w, i) => <div key={i} className="mo-step">
        <div className={`mo-split${w.kind === "sum" || w.kind === "start" ? " sum" : ""}`}>
          <span>{w.kind === "sum" || w.kind === "start" ? <b>{w.label}</b> : w.label}{w.kind === "neutral" && <span className="chip">neutral</span>}{w.kind === "feed" && <span className="chip warn">stale balance</span>}{w.kind === "check" && <span className="chip warn">check</span>}{w.kind === "gap" && <span className="chip warn">to explain</span>}</span>
          <span className="mo-num">{w.amt < 0 ? "−" : i > 0 && w.kind !== "sum" ? "+" : ""}{fmtFull(Math.abs(w.amt))}</span></div>
        {w.note && <p className="note sm">{w.note}</p>}</div>)}</div>
      <Why>Every line but the last is a measured figure, and the last is whatever is left, so the walk always ties. "Stale balance" lines are accounts whose balance feed stopped moving: fix the balance and they go away. "Check" lines are things the bank data and the books disagree on. Home values are your registry estimates, so they move net worth without being saving.</Why>
      </Fold>
      <Fold title="Net worth by account" sub="the same months">
      <div className="card flush">{sr.tie_out.groups.map((g) => <div key={g.name} className="mo-step">
        <div className="mo-split"><span>{g.name}<span className="meta"> · {fmtK(g.open)} to {fmtK(g.close)}</span></span><span className="mo-num">{g.change < 0 ? "−" : "+"}{fmtFull(Math.abs(g.change))}</span></div></div>)}</div>
      </Fold>
    </>}

      <Fold title="From cash flow to the statement" sub="why the two differ">
    <div className="card flush">{sr.bridge.map((b, i) => <div key={i} className="mo-step">
      <div className={`mo-split${b.kind === "sum" || b.kind === "start" ? " sum" : ""}`}>
        <span>{b.kind === "sum" || b.kind === "start" ? <b>{b.label}</b> : b.label}{KIND_CHIP[b.kind] && <span className="chip">{KIND_CHIP[b.kind]}</span>}</span>
        <span className="mo-num">{b.amt < 0 ? "−" : ""}{fmtFull(Math.abs(b.amt))}</span></div>
      {b.note && <p className="note sm">{b.note}</p>}</div>)}</div>
    <div className="card">
      <div className="mo-split"><span>Cash left in the household accounts</span><span className="mo-num">{fmtFull(k.cash_left)}</span></div>
      <p className="note">Take-home deposits {fmtFull(k.take_home)} less all cash out {fmtFull(k.cash_out)}.</p>
      <div className="mo-split"><span>+ Business income that is not paycheck deposits</span><span className="mo-num">{fmtFull(k.business)}</span></div>
      <p className="note">The NCPT pay-out after its withholding (it arrives as transfers) plus the AWT rental net (its own account): both are in the statement, neither is a paycheck deposit.</p>
      <div className="mo-split"><span>+ Equity and timing the statement sets aside</span><span className="mo-num">{fmtFull(k.adjust)}</span></div>
      <p className="note">Mortgage principal, escrow, property tax timing and depreciation from the table above.{Math.abs(k.other) >= 1 ? ` Less ${fmtFull(k.other)} of netting.` : ""}</p>
      <div className="mo-split"><span><b>= Kept in the statement</b></span><span className="mo-num"><b>{fmtFull(k.kept)}</b></span></div>
    </div>
      </Fold>
    {sr.oneoffs.length > 0 && <>
      <Fold title="One-offs in these months" sub="read before the 12-month rate">
      <div className="card flush">{sr.oneoffs.map((o, i) => <button key={i} className="mo-step tap" onClick={() => { if (/^\d{4}-\d\d$/.test(o.month)) setSel(o.month); }} aria-label={`${o.label}, ${o.month}: ${o.note}`}>
        <div className="mo-split"><span>{o.label}<span className="chip">{/^\d{4}-\d\d$/.test(o.month) ? monthLabel(o.month).replace(/ \d{4}$/, "") : o.month}</span></span><span className="mo-num">{fmtFull(o.amt)}</span></div>
        <p className="note">{o.note}</p></button>)}</div>
      </Fold>
    </>}

      <Fold title="What is and is not in it" sub="what counts as saved">
    <div className="card"><ul className="note">
      <li><b>In:</b> pay before tax, the NCPT pay-out (including Julie's solo 401(k) money), AWT rental net, taxable investment income, and the employer's 401(k) and HSA deposits (total compensation). Deferred LTIP pay is not income until it is paid: it is an asset owed to you on the net worth, and it counts here as cash in the March it pays out; taxes are a use of it, shown beside spent and saved. Every 401(k) and HSA dollar is saved, never spent. Health premiums count as a need.</li>
      <li><b>Mortgage principal</b> is neutral: paying it moves money from a liability to an asset with no new money, so it is out of saved and out of the total (about {fmtK(sr.principal)} a year, still named in the bridge). The interest is a housing need and counts as spending.</li>
      <li><b>Property tax and purchases</b> are smoothed: a tax bill month or a large purchase does not move the rate; the cash view above shows when the cash left.</li>
      <li><b>Not in it:</b> growth and reinvested dividends inside the 401(k)s, IRAs and the HSA (the money going in is counted). Income from the taxable accounts is in.</li>
    </ul></div>
      </Fold>
    {line && <Sheet title={line.label} onClose={() => setLine(null)}>
      <p className="note">{line.note ?? "A total of the lines around it."}</p>
      <div className="mo-split"><span>Last 12 months</span><span className="mo-num">{fmtFull(line.amt)}</span></div>
      <div className="mo-split"><span>Of gross income</span><span className="mo-num">{pct(line.amt / statementGross, 1)}</span></div>
      {lineTarget(line.k, go, openFlow) && <button className="btn" onClick={() => { const t = lineTarget(line.k, go, openFlow); setLine(null); t?.(); }}>{line.k === "taxes" || line.k === "pretax" || line.k === "health" ? "Open tax and retirement room" : line.k === "invest" ? "Open investment income" : "Open income and outflows"}</button>}
    </Sheet>}
  </>;
}

/** What needs and choices are made of (the phone's ten spending lines are choices; everything else is needs), as one bar each
    with its parts listed beneath. `per` picks the 12-month or 3-month average; `k` scales a month to a year. */
export function SplitBars({ m, per, k, typical, openFlow }: { m: MoneyFile; per: "3m" | "12m"; k: number; typical: boolean; openFlow: () => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const c = m.savings_review?.composition;
  if (!c) return null;
  const phoneSplit = choicesAreSpendingLines(m);
  const d = open ? splitDetail(m, open, per, typical) : null;
  const val = (r: SrPart) => (per === "3m" ? (typical ? r.t3 : r.m3) : typical ? r.t12 : r.m12) * k;
  const side = (title: string, all: SrPart[]) => {
    const rows = all.filter((r) => Math.abs(val(r)) >= 1);   // no "−$0" lines
    const tot = rows.reduce((s, r) => s + val(r), 0), drawn = rows.reduce((s, r) => s + Math.max(0, val(r)), 0);   // a row below zero has no piece of the bar
    return <div className="card" key={title}>
      <div className="mo-split"><span><b>{title}</b></span><span className="mo-num">{fmtK(tot)}</span></div>
      <svg className="cp-bar" viewBox="0 0 100 6" preserveAspectRatio="none" role="img" aria-label={`${title}: ${rows.map((r) => `${r.name} ${tot ? Math.round((val(r) / tot) * 100) : 0} percent`).join(", ")}`}>
        {(() => { let x = 0; return rows.map((r) => { const w = val(r) > 0 ? (val(r) / drawn) * 100 : 0, e = w > 0 ? <rect key={r.name} className={`cp-seg ${catClass(r.name)}`} x={x} y={0} width={Math.max(0.6, w - 0.6)} height={6} /> : null; x += w; return e; }); })()}
      </svg>
      {rows.map((r) => { const inside = <><span><i className={`fl-sw cp-sw ${catClass(r.name)}`} />{r.name}</span><span className="mo-num">{fmtK(val(r))} <small>{tot ? Math.round((val(r) / tot) * 100) : 0}%</small>{r.name !== "Other" && c.rows && " ›"}</span></>;
        return r.name !== "Other" && c.rows
          ? <button type="button" className="mo-split cp-row" key={r.name} onClick={() => setOpen(r.name)} aria-label={`${r.name}: its payments`}>{inside}</button>
          : <div className="mo-split" key={r.name}>{inside}</div>; })}
    </div>;
  };
  return <>
    <h2>What is inside needs and {phoneSplit ? "choices" : "discretionary"}<small>{phoneSplit ? "ten spending lines are choices" : "older statement split by sub-category"}</small></h2>
    {side("Needs", c.needs)}{side(phoneSplit ? "Choices" : "Discretionary", c.disc)}
    {open && d && <Sheet title={open} onClose={() => setOpen(null)}>
      <p className="meta">{fmtFull(d.total / (d.months.length || 1))} a month on average over {d.months.length} months{typical && d.months.length < (per === "3m" ? 3 : 12) ? " (one-off pay months left out)" : ""} · {fmtFull(d.total)} in all</p>
      <div className="card flush cp-list">{d.rows.map((x, i) => x.c !== "adjustment" ? <ChargeLine key={i} c={{ d: x.d, a: x.a, v: x.v, i: x.i }} /> : <div className="mo-split" key={i}>
        <span>{x.v}<small className="meta"> all of {monthLabel(x.d.slice(0, 7)).slice(0, 3)}</small></span>
        <span className="mo-num">{fmtFull(x.a)}</span></div>)}
        {!d.rows.length && <div className="mo-split"><span className="meta">No payments in these months.</span></div>}
      </div>
    </Sheet>}
    <p className="note">{phoneSplit ? "The ten spending lines are choices; everything outside them is needs. Both add to the household spending total." : "This saved copy uses the older statement split. The latest desk update uses the ten spending lines as choices and everything else as needs."} <button className="linkish" onClick={openFlow}>Open income and outflows</button></p>
  </>;
}
import type { SrPart } from "./lib/moneyTypes.ts";
