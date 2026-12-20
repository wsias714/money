/** The top of Spending: the year against its targets, what runs over, where each category stands, what is coming, and a merchant search. */
import { useState } from "react";
import "./moneyScreens.css";
import { Sheet } from "./Chrome.tsx";
import type { Go } from "./Chrome.tsx";
import type { MoneyFile } from "./lib/moneyTypes.ts";
import { comingUp, findMerchants, offPlan, yearView } from "./lib/spendView.ts";
import type { Category, Merchant, Upcoming } from "./lib/spendView.ts";
import { CategorySheet, Charges } from "./SpendDrill.tsx";
import { Bar } from "./MoneyOverview.tsx";
import { fmtFull, fmtK, shortDate } from "./lib/moneyFormat.ts";

const signed = (v: number) => `${v >= 0 ? "+" : "−"}${fmtK(Math.abs(v))}`;
const when = (d: string) => (d.length === 7 ? new Date(`${d}-01T00:00:00`).toLocaleDateString("en-US", { month: "short" }) : shortDate(d));

function CatRow({ c, open }: { c: Category; open: (name: string) => void }) {
  const max = Math.max(c.target, c.spent, 1), over = c.diff >= 500 && c.diff >= c.expected * 0.1;
  return <button className="mo-step tap" onClick={() => open(c.name)} aria-label={`${c.name}: ${fmtFull(c.spent)} of ${fmtFull(c.target)}. Open`}>
    <div className="mo-split"><span>{c.name}</span><span className="mo-num">{fmtK(c.spent)} <small>/ {fmtK(c.target)}</small></span></div>
    <Bar value={c.spent} max={max} ticks={[c.expected]} tone={over ? "warn" : ""} label={`${c.name}: spent ${fmtK(c.spent)}, expected by now ${fmtK(c.expected)}, year ${fmtK(c.target)}`} />
  </button>;
}

export function SpendPlan({ m, go }: { m: MoneyFile; go?: (g: Go) => void }) {
  const view = yearView(m, m.plan.budgets);
  const [cat, setCat] = useState<string | null>(null), [all, setAll] = useState(false), [q, setQ] = useState("");
  const [shop, setShop] = useState<Merchant | null>(null), [item, setItem] = useState<Upcoming | null>(null), [monthly, setMonthly] = useState(false);
  if (!view) return null;
  const off = offPlan(view.categories), up = comingUp(m, m.data_through), found = findMerchants(m, q);
  const sel = view.categories.find((c) => c.name === cat);
  const diff = view.spent - view.expected;
  const monthlyTotal = up.monthly.reduce((t, r) => t + r.per_month, 0);
  return <>
    <button className="card mo-card-tap" onClick={() => setAll(true)} aria-label={`Spent ${fmtFull(view.spent)} of ${fmtFull(view.target)} in ${view.year}. Open by category`}>
      <span className="meta">Spent in {view.year}, against the plan</span>
      <span className="mo-split"><b className="mo-rate">{fmtK(view.spent)}</b><span className={`chip ${diff > 0 ? "warn" : "ok"}`}>{fmtK(Math.abs(diff))} {diff > 0 ? "over" : "under"} pace</span></span>
      <Bar value={view.spent} max={Math.max(view.target, view.spent)} ticks={[view.expected]} tone={diff > 0 ? "warn" : ""} label={`${fmtK(view.spent)} of ${fmtK(view.target)}`} />
      <span className="meta">Plan {fmtK(view.target)}; by {shortDate(view.through)} it expected {fmtK(view.expected)} ›</span>
    </button>

    <input className="search" type="search" placeholder="Search a merchant" aria-label="Search a merchant" value={q} onChange={(e) => setQ(e.target.value)} />
    {q.trim().length >= 2 && <div className="card flush">
      {found.slice(0, 8).map((x) => <button className="mo-row tap" key={x.name} onClick={() => setShop(x)}>
        <span className="mo-split"><span className="mo-who"><span className="t">{x.name}</span><span className="meta">{x.charges.length} {x.charges.length === 1 ? "charge" : "charges"} in {view.year - 1}–{view.year} · typical {fmtFull(x.total / x.charges.length)}</span></span><span className="mo-num">{fmtFull(x.total)}</span></span>
      </button>)}
      {found.length === 0 && <div className="meta p">No merchant matches.</div>}
    </div>}

    {off.length > 0 && <>
      <h2>Off plan<small>tap for the charges</small></h2>
      <div className="card flush">{off.slice(0, 5).map((c) => <button className="mo-row tap" key={c.name} onClick={() => setCat(c.name)}>
        <span className="mo-split"><span className="mo-who"><span className="t">{c.name}</span><span className="meta">last 30 days {fmtK(c.last30)}, a planned month {fmtK(c.target / 12)}</span></span><span className={`chip ${c.diff > 0 ? "warn" : "ok"}`}>year {signed(c.diff)}</span></span>
      </button>)}</div>
    </>}

    <h2>By category<small>mark = where it should be today</small></h2>
    <div className="card flush">{view.categories.slice(0, 8).map((c) => <CatRow key={c.name} c={c} open={setCat} />)}
      {view.categories.length > 8 && <details className="more"><summary>{view.categories.length - 8} more</summary>{view.categories.slice(8).map((c) => <CatRow key={c.name} c={c} open={setCat} />)}</details>}
    </div>

    <h2>Coming up<small>next 90 days, cash out</small></h2>
    <div className="card flush">
      {up.items.map((x, i) => <button className="mo-row tap" key={i} onClick={() => setItem(x)}>
        <span className="mo-split"><span className="mo-who"><span className="t">{x.name}</span><span className="meta">{when(x.date)} · {x.from === "plan" ? "project plan" : x.from === "tax" ? "tax" : "bill"}</span></span><span className="mo-num">{fmtFull(x.amount)}</span></span>
      </button>)}
      {up.monthly.length > 0 && <button className="mo-row tap" onClick={() => setMonthly(true)}>
        <span className="mo-split"><span className="mo-who"><span className="t">{up.monthly.length} regular bills</span><span className="meta">weekly to monthly</span></span><span className="mo-num">{fmtFull(monthlyTotal)}/mo ›</span></span>
      </button>}
      {up.items.length === 0 && up.monthly.length === 0 && <div className="meta p">Nothing scheduled.</div>}
    </div>

    {all && !sel && <Sheet title={`${view.year} by category`} onClose={() => setAll(false)}>
      <div className="card flush">{view.categories.map((c) => <CatRow key={c.name} c={c} open={setCat} />)}</div>
    </Sheet>}
    {sel && <CategorySheet m={m} names={[sel.name]} title={sel.name} onClose={() => setCat(null)}>
      <div className="card flush">
        <div className="mo-row"><span className="t">Spent in {view.year}</span><b className="mo-num">{fmtFull(sel.spent)}</b></div>
        <div className="mo-row"><span className="t">Expected by {shortDate(view.through)}</span><span className="mo-num">{fmtFull(sel.expected)}</span></div>
        <div className="mo-row"><span className="t">Plan for the year</span><span className="mo-num">{fmtFull(sel.target)}</span></div>
      </div>
      <p className="note">{sel.source === "budget" ? "The plan is the budget you set in Plan." : sel.source === "usual payment" ? `The plan is the usual monthly payment at the end of ${view.year - 1}, twelve times.` : `The plan is what you spent in ${view.year - 1}${sel.oneOff >= 1 ? `, with a one-off ${fmtK(sel.oneOff)} left out` : ""}.`}</p>
      {m.spend.lines.some((l) => l.name === sel.name) && <button className="wide" onClick={() => go?.({ tab: "plan", sub: "bal" })}>Set a budget in Plan ›</button>}
    </CategorySheet>}
    {shop && <Sheet title={`${shop.name}, ${fmtFull(shop.total)}`} onClose={() => setShop(null)}>
      <div className="card flush"><Charges rows={shop.charges} /></div>
      <p className="note">Filed under {[...new Set(shop.charges.map((c) => c.category))].join(", ")}.</p>
    </Sheet>}
    {item && <Sheet title={item.name} onClose={() => setItem(null)}>
      <div className="card flush">
        <div className="mo-row"><span className="t">Amount</span><b className="mo-num">{fmtFull(item.amount)}</b></div>
        <div className="mo-row"><span className="t">When</span><span className="mo-num">{when(item.date)}</span></div>
        {item.details.map(([k, v]) => <div className="mo-row" key={k}><span className="t">{k}</span><span className="mo-val">{v}</span></div>)}
      </div>
      {item.from !== "bill" && <button className="wide" onClick={() => go?.({ tab: "plan", sub: item.from === "tax" ? "tax" : "out" })}>Open in Plan ›</button>}
    </Sheet>}
    {monthly && <Sheet title="Regular bills" onClose={() => setMonthly(false)}>
      <div className="card flush">{up.monthly.map((r) => <details className="mo-month" key={r.name}>
        <summary className="mo-split"><span>{r.name}</span><span className="mo-num">{fmtFull(r.per_month)}/mo ›</span></summary>
        <div className="mo-row"><span className="t">{r.cadence}, last {shortDate(r.last)}, next {shortDate(r.next)}</span><span className="mo-num">{fmtFull(r.amount)}</span></div>
        {findMerchants(m, r.vendor || r.name).slice(0, 1).map((x) => <div key={x.name}><div className="meta p">Every charge from {x.name} in {view.year - 1}–{view.year}</div><Charges rows={x.charges} /></div>)}
      </details>)}</div>
    </Sheet>}
  </>;
}
