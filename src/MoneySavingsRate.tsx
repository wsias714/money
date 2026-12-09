/* Savings and spending rates, in full (Wade 12-08). The headline rate is an accounting figure, not a cash-flow one: property tax is spread over the
   year, purchases are depreciated, mortgage principal and escrow are taken out of spending, 401(k) and HSA saving is taken from pay before it is
   deposited. This page states the rate three ways with each numerator and denominator, lists the statement behind it, and walks the statement back
   to cash flow line by line. The desk builds it (tiller-cashflow src/savings_review.py); nothing is computed here but percentages. */
import { useState } from "react";
import "./MoneyFlow.css";
import type { MoneyFile, SavingsReview, SrLine, SrRates } from "./lib/moneyTypes.ts";
import type { Go } from "./Chrome.tsx";
import { Sheet } from "./Chrome.tsx";
import { fmtFull, fmtK } from "./lib/moneyFormat.ts";
import { monthLabel } from "./lib/moneyEngine.ts";

const pct = (v: number, d = 0) => `${(v * 100).toFixed(d)}%`;
type Basis = "typical" | "t12";
type Which = "gross" | "spendable" | "wealth";

function Seg<T extends string>({ label, value, set, opts }: { label: string; value: T; set: (v: T) => void; opts: [T, string][] }) {
  return <div className="mo-seg" role="group" aria-label={label}>{opts.map(([v, t]) => <button key={v} className={value === v ? "on" : ""} aria-pressed={value === v} onClick={() => set(v)}>{t}</button>)}</div>;
}

const MEASURES: { id: Which; title: string; short: string; how: (r: SrRates, sr: SavingsReview) => string }[] = [
  { id: "gross", title: "Saved, of gross income", short: "What you keep or set aside, of everything earned before tax",
    how: (r) => `${fmtFull(r.gross.num)} saved of ${fmtFull(r.gross.den)} gross income. Saved is what is left of spendable pay, plus the 401(k) and HSA taken from pay, plus investment income paid in taxable accounts and reinvested. This is the headline.` },
  { id: "spendable", title: "Kept, of spendable pay", short: "Cash view: what is left of what could have been spent",
    how: (r) => `${fmtFull(r.spendable.num)} kept of ${fmtFull(r.spendable.den)} spendable pay (the paychecks' deposits and the businesses' pay-out, after tax and after the 401(k), HSA and health premiums). Nothing taken from pay before deposit is in it, so it is the strictest of the three.` },
  { id: "wealth", title: "Wealth-building, with the employer match", short: "Adds the 401(k) match, which is never cash",
    how: (r, sr) => `${fmtFull(r.wealth.num)} of ${fmtFull(r.wealth.den)}: the saved figure plus the employer 401(k) match (${fmtFull(sr.match)} a year, accrued monthly although it lands in one January lump), against gross income plus the match. Mortgage principal (${fmtFull(sr.principal)}) is already inside what is kept, so it is not added a second time.` },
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
  const hi = Math.min(1, Math.max(0.3, ...rows.map((r) => r.rate_gross))), lo = Math.min(0, ...rows.map((r) => r.rate_gross));
  const y = (v: number) => B - ((B - T) * (v - lo)) / (hi - lo);
  return <svg className="fl-chart" viewBox={`0 0 ${W} ${H}`} role="group" aria-label="Saved of gross income by month. Tap a month.">
    {[lo, 0, hi].filter((v, i, a) => a.indexOf(v) === i).map((v) => <g key={v}><line className="grid" x1={L} x2={R} y1={y(v)} y2={y(v)} /><text x={L - 5} y={y(v) + 3} textAnchor="end">{pct(v)}</text></g>)}
    {rows.map((r, i) => {
      const x = L + i * step + (step - bw) / 2, on = sel === r.month, v = Math.max(lo, Math.min(hi, r.rate_gross));
      return <g key={r.month} className={`fl-col${on ? " on" : ""}${sel && !on ? " dim" : ""}`} role="button" tabIndex={0} aria-pressed={on}
        aria-label={`${monthLabel(r.month)}: saved ${pct(r.rate_gross)} of gross${r.lump ? ", a one-off pay month" : ""}`} onClick={() => pick(r.month)}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(r.month); } }}>
        <rect className="hit" x={L + i * step} y={T} width={step} height={B - T + 20} />
        {on && <rect className="selbg" x={L + i * step + 0.5} y={T} width={step - 1} height={B - T} />}
        <rect className={r.lump ? "fl-kept" : "fl-pay"} x={x} y={Math.min(y(v), y(0))} width={bw} height={Math.max(1, Math.abs(y(0) - y(v)))} />
        <text className="mon" x={L + i * step + step / 2} y={B + 14} textAnchor="middle">{monthLabel(r.month).slice(0, 1)}</text>
      </g>;
    })}
  </svg>;
}

export function SavingsRatePage({ m, go, openFlow }: { m: MoneyFile; go?: (g: Go) => void; openFlow?: () => void }) {
  const sr = m.savings_review;
  const [basis, setBasis] = useState<Basis>("typical");
  const [open, setOpen] = useState<Which>("gross");
  const [sel, setSel] = useState<string | null>(null);
  const [line, setLine] = useState<SrLine | null>(null);
  if (!sr) return <div className="empty">The savings figures are not in this file yet. They come with the next desk export.</div>;
  const r = sr.measures[basis], statementGross = sr.statement.find((s) => s.k === "gross")?.amt ?? 1;
  const month = sel ? sr.monthly.find((x) => x.month === sel) : null;
  const k = sr.cash;
  return <>
    <Seg label="Months counted" value={basis} set={setBasis} opts={[["typical", `Typical months (${sr.measures.typical_months})`], ["t12", "All 12 months"]]} />
    <div className="mo-tiles t2">
      {MEASURES.slice(0, 2).map((x) => <button key={x.id} className={`mo-tile tap${open === x.id ? " on" : ""}`} onClick={() => setOpen(x.id)} aria-pressed={open === x.id} aria-label={`${x.title}: ${pct(r[x.id].rate)}. Show how`}>
        <span>{x.id === "gross" ? "Saved of gross" : "Kept of spendable pay"}</span><b>{pct(r[x.id].rate)}</b><em>{fmtK(r[x.id].num)} of {fmtK(r[x.id].den)}</em></button>)}
    </div>
    <div className="mo-tiles t2">
      <button className={`mo-tile tap${open === "wealth" ? " on" : ""}`} onClick={() => setOpen("wealth")} aria-pressed={open === "wealth"} aria-label={`Wealth-building: ${pct(r.wealth.rate)}. Show how`}>
        <span>Wealth-building</span><b>{pct(r.wealth.rate)}</b><em>with employer match</em></button>
      <div className="mo-tile"><span>Spent</span><b>{pct(r.spend_gross)}</b><em>of gross · {pct(r.spend_spendable)} of spendable</em></div>
    </div>
    {MEASURES.filter((x) => x.id === open).map((x) => <div className="card" key={x.id}><div className="mo-split"><span><b>{x.title}</b></span><span className="mo-num">{pct(r[x.id].rate, 1)}</span></div>
      <p className="note">{x.short}. {x.how(r, sr)}</p></div>)}
    <p className="note">{basis === "typical" ? `Typical months leave out the ${12 - sr.measures.typical_months} months with a bonus, an LTIP payment or a third paycheck, so this is the habit.` : "All 12 months include every bonus, LTIP payment and third paycheck, so one-off pay lifts it."} The 12-month rate is the year as it happened: see the one-offs below before reading it as a habit.</p>

    <h2 id="sr-months">Month by month<small>saved of gross · tap a month</small></h2>
    <div className="card flush">
      <RateChart sr={sr} sel={sel} pick={(mo) => setSel(sel === mo ? null : mo)} />
      {month && <div className="mo-split fl-read"><span>{monthLabel(month.month)}{month.lump ? " · one-off pay" : ""}</span><span className="mo-num">{pct(month.rate_gross, 1)} <small>{fmtK(month.kept + month.pretax + month.invest)} of {fmtK(month.gross)}</small></span></div>}
      <p className="note fl-cap">Dashed bars are months with a bonus, LTIP or third paycheck. Negative months are a tax payment or a large bill landing, not a change in habit.</p>
    </div>

    <h2>The statement behind it<small>last 12 months · tap a line</small></h2>
    <div className="card flush">{sr.statement.map((s) => {
      const body = <div className={`mo-split${s.kind === "sum" ? " sum" : ""}`}><span>{s.kind === "sum" ? <b>{s.label}</b> : s.label}</span><span className="mo-num">{s.kind === "out" ? "−" : s.kind === "saved" ? "↳ " : ""}{fmtFull(s.amt)} <small>{pct(s.amt / statementGross)}</small></span></div>;
      return <button key={s.k} className="mo-step tap" onClick={() => setLine(s)} aria-label={`${s.label}: what it is`}>{body}</button>;
    })}</div>
    <p className="note">Percentages are of gross income. Tap a line for what it counts and where it leads.</p>

    {sr.saved_parts && <>
      <h2>What the saved money is<small>last 12 months · retirement tracked from the documents</small></h2>
      <div className="card flush">{sr.saved_parts.map((p, i) => <div key={i} className="mo-step">
        <div className={`mo-split${p.kind === "sum" ? " sum" : ""}`}><span>{p.kind === "sum" ? <b>{p.label}</b> : p.label}{p.kind === "retirement" && <span className="chip">retirement</span>}{p.kind === "equity" && <span className="chip">equity</span>}{p.kind === "accrued" && <span className="chip">not in saved</span>}</span>
          <span className="mo-num">{fmtFull(p.amt)}</span></div>
        {p.note && <p className="note sm">{p.note}</p>}</div>)}</div>
    </>}

    <h2>From cash flow to the statement<small>why the two differ</small></h2>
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

    {sr.oneoffs.length > 0 && <>
      <h2>One-offs in these months<small>read these before the 12-month rate</small></h2>
      <div className="card flush">{sr.oneoffs.map((o, i) => <button key={i} className="mo-step tap" onClick={() => { if (/^\d{4}-\d\d$/.test(o.month)) setSel(o.month); }} aria-label={`${o.label}, ${o.month}: ${o.note}`}>
        <div className="mo-split"><span>{o.label}<span className="chip">{/^\d{4}-\d\d$/.test(o.month) ? monthLabel(o.month).replace(/ \d{4}$/, "") : o.month}</span></span><span className="mo-num">{fmtFull(o.amt)}</span></div>
        <p className="note">{o.note}</p></button>)}</div>
    </>}

    <h2>What is and is not in it</h2>
    <div className="card"><ul className="note">
      <li><b>In:</b> pay before tax, the NCPT pay-out (including Julie's solo 401(k) money), AWT rental net, taxable investment income; the 401(k) and HSA taken from pay count as saved; health premiums count as a need.</li>
      <li><b>Mortgage principal</b> is kept, not spent: the statement takes interest only, so principal is in the saved figure (about {fmtK(sr.principal)} a year) and named in the bridge.</li>
      <li><b>Property tax and purchases</b> are smoothed: a tax bill month or a large purchase does not move the rate; the cash view above shows when the cash left.</li>
      <li><b>Not in it:</b> the PIMCO 401(k) match except in wealth-building (it lands once a year, in January); reinvested dividends inside 401(k)s, IRAs and the HSA.</li>
    </ul></div>
    {line && <Sheet title={line.label} onClose={() => setLine(null)}>
      <p className="note">{line.note ?? "A total of the lines around it."}</p>
      <div className="mo-split"><span>Last 12 months</span><span className="mo-num">{fmtFull(line.amt)}</span></div>
      <div className="mo-split"><span>Of gross income</span><span className="mo-num">{pct(line.amt / statementGross, 1)}</span></div>
      {lineTarget(line.k, go, openFlow) && <button className="btn" onClick={() => { const t = lineTarget(line.k, go, openFlow); setLine(null); t?.(); }}>{line.k === "taxes" || line.k === "pretax" || line.k === "health" ? "Open tax and retirement room" : line.k === "invest" ? "Open investment income" : "Open income and outflows"}</button>}
    </Sheet>}
  </>;
}

/** What the needs and the discretionary steps of the top-line waterfall are made of (the statement's own split, by sub-category), as one bar each
    with its parts listed beneath. `per` picks the 12-month or 3-month average; `k` scales a month to a year. */
export function SplitBars({ m, per, k, typical, openFlow }: { m: MoneyFile; per: "3m" | "12m"; k: number; typical: boolean; openFlow: () => void }) {
  const c = m.savings_review?.composition;
  if (!c) return null;
  const val = (r: SrPart) => (per === "3m" ? (typical ? r.t3 : r.m3) : typical ? r.t12 : r.m12) * k;
  const side = (title: string, rows: SrPart[]) => {
    const tot = rows.reduce((s, r) => s + val(r), 0);
    return <div className="card" key={title}>
      <div className="mo-split"><span><b>{title}</b></span><span className="mo-num">{fmtK(tot)}</span></div>
      <svg className="cp-bar" viewBox="0 0 100 6" preserveAspectRatio="none" role="img" aria-label={`${title}: ${rows.map((r) => `${r.name} ${tot ? Math.round((val(r) / tot) * 100) : 0} percent`).join(", ")}`}>
        {(() => { let x = 0; return rows.map((r, i) => { const w = tot ? (val(r) / tot) * 100 : 0, e = w > 0 ? <rect key={r.name} className={`cp-seg c${i % 8}`} x={x} y={0} width={Math.max(0.6, w - 0.6)} height={6} /> : null; x += w; return e; }); })()}
      </svg>
      {rows.map((r, i) => <div className="mo-split" key={r.name}><span><i className={`fl-sw cp-sw c${i % 8}`} />{r.name}</span><span className="mo-num">{fmtK(val(r))} <small>{tot ? Math.round((val(r) / tot) * 100) : 0}%</small></span></div>)}
    </div>;
  };
  return <>
    <h2>What is inside needs and discretionary<small>this split, by sub-category</small></h2>
    {side("Needs", c.needs)}{side("Discretionary", c.disc)}
    <p className="note">This is the statement's own split. Income and outflows splits the same spending by spending line (upgrades, enriching, fun) instead, so its needs differ; both add to the same total. <button className="linkish" onClick={openFlow}>Open income and outflows</button></p>
  </>;
}
import type { SrPart } from "./lib/moneyTypes.ts";
