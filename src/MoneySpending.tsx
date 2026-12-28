import { pageState } from "./lib/sheetHistory.ts";
import { SpendPlan } from "./SpendPlan.tsx";
import { useEffect, useRef, useState } from "react";
import "./moneyScreens.css";
import type { Charge, FlowBreakdown, MonthRow, MoneyFile, SpendLine, VendorTotal } from "./lib/moneyTypes.ts";
import type { Money } from "./lib/snapshot.ts";
import { SpendMonth } from "./SpendMonth.tsx";
import { shopName } from "./lib/shopName.ts";
import MoneyBills from "./MoneyBills.tsx";
import { spendMonths } from "./lib/spendView.ts";
import { Sheet } from "./Chrome.tsx";
import { monthLabel } from "./lib/moneyEngine.ts";
import { fmtFull, fmtK, LAYER_LABEL, shortDate, vsUsual, waterfallSteps } from "./lib/moneyFormat.ts";
import { assume } from "./lib/moneyEngine.ts";
import { Bar } from "./MoneyOverview.tsx";
import type { Go } from "./Chrome.tsx";
import { CategoryPage, ChargePage, VendorPage } from "./MoneyDrill.tsx";
import type { Sender } from "./Answer.tsx";
import { monthName } from "./lib/moneyCharges.ts";
import { FlowCard, FlowPage } from "./MoneyFlow.tsx";
import { SavingsRatePage, SplitBars } from "./MoneySavingsRate.tsx";
import { InvestIncomePage } from "./MoneyInvestIncome.tsx";
import { Why } from "./Fold.tsx";

type Per = "3m" | "12m";
type Unit = "month" | "year";   // every average is per month; "year" multiplies it by twelve and says so
/** The waterfall for a month, a year or whatever `k` months stands for: every amount scales, the rate (a fraction) does not. */
const scaleFlow = (f: FlowBreakdown, k: number): FlowBreakdown => Object.fromEntries(
  Object.entries(f).map(([key, v]) => [key, typeof v === "number" && key !== "rate" ? v * k : v])) as unknown as FlowBreakdown;

function Seg<T extends string>({ label, value, set, opts }: { label: string; value: T; set: (v: T) => void; opts: [T, string][] }) {
  return <div className="mo-seg" role="group" aria-label={label}>
    {opts.map(([v, text]) => <button key={v} aria-pressed={value === v} onClick={() => set(v)}>{text}</button>)}
  </div>;
}

/** Spending per month at three horizons (12-month average, 3-month average, last 30 days), all lines and needs only, usual dashed. */
function HorizonChart({ lines }: { lines: SpendLine[] }) {
  const pick = (f: (l: SpendLine) => number, only?: (l: SpendLine) => boolean) => lines.filter(only ?? (() => true)).reduce((s, l) => s + f(l), 0);
  const isNeed = (l: SpendLine) => l.layer === "need";
  const all = [pick((l) => l.n12 / 12), pick((l) => l.n3), pick((l) => l.n30)];
  const need = [pick((l) => l.n12 / 12, isNeed), pick((l) => l.n3, isNeed), pick((l) => l.n30, isNeed)];
  const usual = pick((l) => l.usual30);
  const hasNeed = lines.some(isNeed);   // a file with only choice lines has no needs to draw, not needs of $0
  const names = ["12 mo avg", "3 mo avg", "Last 30 days"];
  const top = Math.max(1, ...all, usual) * 1.1;
  const W = 340, H = 150, L = 20, R = 250, T = 14, B = 120;
  const x = (i: number) => L + ((R - L) * i) / 2, y = (v: number) => B - ((B - T) * v) / top;
  const path = (vs: number[]) => vs.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(" ");
  const aria = `Spending per month: ${names.map((n, i) => `${n} ${fmtK(all[i])}${hasNeed ? `, needs ${fmtK(need[i])}` : ""}`).join("; ")}; usual ${fmtK(usual)}`;
  return <svg className="mo-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={aria}>
    <line className="axis" x1={L} x2={R} y1={B} y2={B} />
    <line className="usual" x1={L} x2={R} y1={y(usual)} y2={y(usual)} />
    {hasNeed && <path className="need" d={path(need)} />}
    <path className="all" d={path(all)} />
    {all.map((v, i) => <circle key={`a${i}`} className="pt" cx={x(i)} cy={y(v)} r="3" />)}
    {hasNeed && need.map((v, i) => <circle key={`n${i}`} className="pt need" cx={x(i)} cy={y(v)} r="2.5" />)}
    {names.map((n, i) => <text key={n} x={x(i)} y={B + 16} textAnchor={i === 0 ? "start" : i === 2 ? "end" : "middle"}>{n}</text>)}
    <text x={R + 6} y={y(all[2]) + 4}>All {fmtK(all[2])}</text>
    {hasNeed && <text x={R + 6} y={y(need[2]) + 4}>Needs {fmtK(need[2])}</text>}
    <text x={R + 6} y={y(usual) - 4}>Usual {fmtK(usual)}</text>
  </svg>;
}

function LineRow({ l, band, k, open }: { l: SpendLine; band: number; k: number; open: () => void }) {
  const u = vsUsual(l.n30, l.usual30, band);
  const max = Math.max(l.n30, l.usual30, 1) * 1.05;
  return <button className="mo-line tap" onClick={open} aria-label={`${l.name}: details`}>
    <div className="mo-split"><span><span className="t">{l.name}</span> <span className={`chip layer-${l.layer}`}>{LAYER_LABEL[l.layer]}</span></span><span className="mo-num t">{fmtK(l.n30)}</span></div>
    <Bar value={l.n30} max={max} tone={u.state === "above" ? "warn" : ""} ticks={[l.usual30]} label={`${l.name}: ${fmtK(l.n30)} in 30 days, usual ${fmtK(l.usual30)}`} />
    <div className="mo-split meta">
      <span>usual {fmtK(l.usual30)} · 3-mo avg {fmtK(l.n3 * k)}{k === 1 ? "/mo" : "/yr"} · 12-mo avg {fmtK((l.n12 / 12) * k)}{k === 1 ? "/mo" : "/yr"}</span>
      <span className={u.state === "above" ? "warn" : u.state === "below" ? "ok" : ""}>{u.state === "above" ? `▲ ${u.pct}% above` : u.state === "below" ? `▼ ${u.pct}% below` : "about usual"}</span>
    </div>
  </button>;
}

const median = (v: number[]) => { const s = [...v].sort((a, b) => a - b); const n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : 0; };

/** Vendor rows: name, 12-month total, 3-month monthly pace. A tap (when given) opens the vendor's page. */
function VendorRows({ rows, open }: { rows: VendorTotal[]; open?: (v: VendorTotal) => void }) {
  return <div className="card flush">{rows.map((v) => {
    const body = <><span className="t">{shopName(v.name).name}</span><span className="mo-num">{fmtK(v.n12)}<small> {fmtK(v.n3)}/mo now</small></span></>;
    return open && v.series?.length ? <button key={v.name} className="mo-row tap" onClick={() => open(v)} aria-label={`${shopName(v.name).name}: details`}><span className="mo-split">{body}</span></button>
      : <div className="mo-row" key={v.name}>{body}</div>;
  })}</div>;
}

/** One month: where the gross came from, what went out, what was kept, and why it is called one-off pay. */
function MonthSheet({ r, regular, m, open, onClose }: { r: MonthRow; regular: number; m: MoneyFile; open: (line: string, month: string) => void; onClose: () => void }) {
  const where = new Map<string, number>();
  for (const c of m.spend.charges ?? []) if (c.d.startsWith(r.month)) where.set(c.k, (where.get(c.k) ?? 0) + c.a);
  const name = (k: string) => k === "needs" ? "Needs" : m.spend.lines.find((l) => l.key === k)?.name ?? k;
  return <Sheet title={monthLabel(r.month)} onClose={onClose}>
    <div className="card flush">
      <div className="mo-row"><span className="t">Pay<span className="meta"> grossed up from take-home</span></span><span className="mo-num">{fmtFull(r.wages)}</span></div>
      <div className="mo-row"><span className="t">NCPT pay-out</span><span className="mo-num">{fmtFull(r.ncpt)}</span></div>
      <div className="mo-row"><span className="t">AWT rental</span><span className="mo-num">{fmtFull(r.awt)}</span></div>
      <div className="mo-row"><span className="t">Gross income</span><b className="mo-num">{fmtFull(r.gross)}</b></div>
      <div className="mo-row"><span className="t">Taxes</span><span className="mo-num">{fmtFull(r.taxes)}</span></div>
      <div className="mo-row"><span className="t">Spent</span><span className="mo-num">{fmtFull(r.spend)}</span></div>
      <div className="mo-row"><span className="t">Left</span><b className={`mo-num ${r.left < 0 ? "down" : ""}`}>{fmtFull(r.left)}</b></div>
    </div>
    {where.size > 0 && <><h2>Where it went<small>tap a line for its charges</small></h2>
      <div className="card flush">{[...where.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => <button key={k} className="mo-row tap" onClick={() => open(name(k), r.month)}><span className="mo-split"><span className="t">{name(k)}</span><span className="mo-num">{fmtFull(v)}</span></span></button>)}</div>
      <Why>{monthName(r.month)} charges by spending line: money out of the bank, NCPT and the nanny left out. It can add up to less than Spent above, which also spreads some costs (mortgage interest, taxes) across the year.</Why></>}
    <p className="note">{r.lump ? (r.paychecks ?? 0) >= 3 ? ` Three paychecks landed this month (pay is every other Friday, so two months a year have three). That is ${fmtFull(r.wages - regular)} above a regular month (${fmtFull(regular)}). It is real pay and it counts in the year; the typical-month figures leave it out so one month does not flatter them.` : ` One-off pay: this month's pay was ${fmtFull(r.wages - regular)} above a regular month (${fmtFull(regular)}), so it is left out of "regular pay".` : ""}{r.taxes > r.gross * 0.4 ? " Taxes this month include a payment made in cash, so the month looks poorer than it was." : ""}</p>
  </Sheet>;
}

type Drill = { k: "cat" | "vendor" | "charge" | "flow" | "invest" | "rate"; name: string; month?: string; charge?: Charge };
/** Which view and month were showing, for a page opened over them from elsewhere. */
const kept: { view: "month" | "year" | "bills"; at: number } = { view: "month", at: -1 };
/** The same with the pages open on top and where each was scrolled, for coming Back from another tab. */
export type SpendSpot = typeof kept & { stack: Drill[]; base: number; scrolls: number[] };

/** Spending: where the top line goes, short vs long term, a horizon chart and category lines with their layers. */
export function MoneySpending({ m, recent = [], focusCat, focusVendor, focusFlow, focusMonth, bills, spot, onSpot, from, go, data, send, can }: { m: MoneyFile; recent?: NonNullable<Money["recent"]>; focusCat?: string; focusVendor?: string; focusFlow?: "flow" | "invest" | "rate"; focusMonth?: string; bills?: boolean; spot?: SpendSpot; onSpot?: (s: SpendSpot) => void; from?: string; go?: (g: Go) => void; data?: Money; send?: Sender; can?: boolean }) {
  const [per, setPer] = useState<Per>("3m");
  const [unit, setUnit] = useState<Unit>("month");
  const [month, setMonth] = useState<MonthRow | null>(null);
  const [capital, setCapital] = useState(false);
  // Category and vendor pages replace the screen (a normal scrolling page) and stack: category > vendor > another category.
  // Each one is a browser-history step, so the phone's back swipe and the Back button both step out one level.
  const [stack, setStack] = useState<Drill[]>(spot?.stack ?? (focusFlow === "rate" ? [{ k: "rate", name: "Savings rate" }] : focusFlow === "invest" ? [{ k: "invest", name: "Investment income" }] : focusFlow ? [{ k: "flow", name: "Income and outflows", month: focusMonth }] : focusVendor ? [{ k: "vendor", name: focusVendor }] : focusCat ? [{ k: "cat", name: focusCat }] : []));
  const scrolls = useRef<number[]>([...(spot?.scrolls ?? [])]);
  const back = !!(focusCat || focusVendor || focusFlow);   // a page opened over it: the view underneath stays
  const [view, setView] = useState<"month" | "year" | "bills">(spot?.view ?? (bills ? "bills" : back ? kept.view : "month")), [at, setAt] = useState(() => spot?.at ?? (back && kept.at >= 0 ? kept.at : Math.max(0, spendMonths(m).length - 1)));
  useEffect(() => { kept.view = view; kept.at = at; }, [view, at]);
  // Landed on a page from another tab: that tap's history step is the page's own, so one Back returns there.
  const [base] = useState(spot?.base ?? (from && back ? 1 : 0));
  useEffect(() => { if (!spot && !base && back) window.history.pushState({ ...pageState(window.history.state), moDepth: 1 }, ""); }, [spot, base, back, focusCat, focusVendor, focusFlow]);   // Back to it: its steps are already in history
  useEffect(() => { onSpot?.({ view, at, stack, base, scrolls: scrolls.current }); }, [view, at, stack, base, onSpot]);
  useEffect(() => {
    // The depth rides in history.state, so a pop to a shallower entry closes exactly that many levels and a forward step (or a pop the page did not make) cannot drop one.
    const pop = (e: PopStateEvent) => setStack((s) => {
      const depth = Math.min(s.length, Number((e.state as { moDepth?: number } | null)?.moDepth ?? base));
      if (depth >= s.length) return s;
      const y = scrolls.current[depth] ?? 0; requestAnimationFrame(() => window.scrollTo(0, y));
      return s.slice(0, depth);
    });
    window.addEventListener("popstate", pop);
    return () => window.removeEventListener("popstate", pop);
  }, [base]);
  const drill = (d: Drill) => { scrolls.current[stack.length] = window.scrollY; window.history.pushState({ ...pageState(window.history.state), moDepth: stack.length + 1 }, ""); setStack((s) => [...s, d]); window.scrollTo(0, 0); };
  const backRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (stack.length) backRef.current?.focus({ preventScroll: true }); }, [stack.length]);
  const setCat = (name: string) => drill({ k: "cat", name });
  const setVendor = (v: VendorTotal) => drill({ k: "vendor", name: v.name });
  const k = unit === "year" ? 12 : 1;
  const [lumps, setLumps] = useState<"without" | "with">("without");
  const raw = m.top_line[per]?.[lumps === "with" ? "with_lumps" : "without_lumps"];
  const flow = raw ? scaleFlow(raw, k) : raw;
  const lines = [...m.spend.lines].sort((a, b) => b.n30 / Math.max(1, b.usual30) - a.n30 / Math.max(1, a.usual30));
  const top = stack[stack.length - 1];
  // Where a step of the top-line waterfall leads: the page with the figures behind it (click-through is a standing rule)
  const stepTarget = (key: string): { go: () => void; what: string } | null => {
    if (key === "gross") return { go: () => drill({ k: "flow", name: "Income and outflows" }), what: "income by source, month by month" };
    if (key === "taxes" || key === "pretax_savings" || key === "health") return go ? { go: () => go({ tab: "plan", sub: "tax" }), what: "tax and retirement room" } : null;
    if (key === "needs") return { go: () => setCat("Needs"), what: "its charges" };
    if (key === "discretionary") return { go: () => drill({ k: "flow", name: "Income and outflows" }), what: "needs against choices, by spending line" };
    if (key === "left" || key === "principal") return { go: () => drill({ k: "rate", name: "Savings rate" }), what: "how the savings rate is built" };
    return null;
  };
  const sheet = month ? <MonthSheet r={month} m={m} regular={median((m.monthly ?? []).filter((r) => !r.lump).map((r) => r.wages))} open={(line, ym) => { setMonth(null); drill({ k: "cat", name: line, month: ym }); }} onClose={() => setMonth(null)} /> : null;
  if (top) {
    const prev = stack.length > 1 ? stack[stack.length - 2].name : base && from ? from : "Spending";
    return <>
      <div className="mo-pagehead">
        <button ref={backRef} className="mo-back" onClick={() => window.history.back()} aria-label={`Back to ${prev}`}>‹ {prev}</button>
        <h2>{top.k === "vendor" || top.k === "charge" ? shopName(top.name).name : top.name}</h2>
      </div>
      {top.k === "rate"
        ? <SavingsRatePage m={m} go={go} openFlow={() => drill({ k: "flow", name: "Income and outflows" })} />
        : top.k === "flow"
        ? <FlowPage key={`f-${top.month ?? ""}`} m={m} month={top.month} go={go} openCat={(n, mo) => drill({ k: "cat", name: n, month: mo })} openMonth={(mo) => { const r = m.monthly?.find((x) => x.month === mo); if (r) setMonth(r); }} openInvest={() => drill({ k: "invest", name: "Investment income" })} />
        : top.k === "invest"
        ? <InvestIncomePage m={m} go={go} />
        : top.k === "charge" && top.charge
        ? <ChargePage key={`x-${top.charge.i}`} c={top.charge} data={data!} send={send!} can={can ?? false} vendor={() => drill({ k: "vendor", name: top.charge!.v })} line={(() => { const n = top.charge!.k === "needs" ? "Needs" : m.spend.lines.find((l) => l.key === top.charge!.k)?.name ?? top.charge!.k; return { label: `All ${n} charges`, go: () => drill({ k: "cat", name: n }) }; })()} />
        : top.k === "cat"
        ? <CategoryPage key={`c-${top.name}-${top.month ?? ""}`} m={m} name={top.name} month={top.month} data={data} send={send} recent={recent} openVendor={(n) => drill({ k: "vendor", name: n })} openCharge={(c) => drill({ k: "charge", name: c.v, charge: c })} />
        : <VendorPage key={`v-${top.name}-${top.month ?? ""}`} m={m} name={top.name} month={top.month} data={data} send={send} vt={m.spend.merchants?.find((v) => v.name === top.name)} openCat={(n) => drill({ k: "cat", name: n })} openCharge={(c) => drill({ k: "charge", name: c.v, charge: c })} />}
      {sheet}
    </>;
  }
  const hasMonths = spendMonths(m).length > 0;
  return <>
    <div className="mo-seg" role="group" aria-label="Spending view">
      {hasMonths && <button aria-pressed={view === "month"} onClick={() => setView("month")}>Month</button>}
      <button aria-pressed={view === "year" || (!hasMonths && view === "month")} onClick={() => setView("year")}>Year</button>
      <button aria-pressed={view === "bills"} onClick={() => setView("bills")}>Bills</button>
    </div>
    {view === "bills" ? <MoneyBills file={m} go={(g) => (g.tab === "spending" && g.vendor ? drill({ k: "vendor", name: g.vendor }) : go?.(g))} /> : hasMonths && view === "month" ? <SpendMonth m={m} at={at} setAt={setAt} /> : <>
    <SpendPlan m={m} go={go} />
    <h2>Where the top line goes</h2>
    <Seg label="Period" value={per} set={setPer} opts={[["3m", "Last 3 months"], ["12m", "Last 12 months"]]} />
    <Seg label="Months counted" value={lumps} set={setLumps} opts={[["without", "Typical month"], ["with", "All months"]]} />
    <Seg label="Units" value={unit} set={setUnit} opts={[["month", "Monthly average"], ["year", "Annualized"]]} />
    {flow && flow.gross > 0 ? <>
      <div className="mo-split meta hdr"><span>{unit === "year" ? "Per year (monthly average × 12)" : "Average per month"}, {per === "3m" ? "last 3 months" : "last 12 months"}</span></div>
      <div className="card flush">{waterfallSteps(flow).map((s) => {
        const to = stepTarget(s.key);
        const body = <><div className="mo-split"><span>{s.label}</span><span className="mo-num">{fmtK(s.value)} <small>{Math.round((s.value / flow.gross) * 100)}%</small></span></div>
          <Bar from={s.from} value={s.value} max={flow.gross} tone={s.kind === "total" ? "" : s.kind === "kept" ? "ok" : "muted"}
            label={`${s.label} ${fmtK(s.value)}, ${Math.round((s.value / flow.gross) * 100)} percent of gross`} /></>;
        return to ? <button className="mo-step tap" key={s.key} onClick={to.go} aria-label={`${s.label}: ${to.what}`}>{body}</button> : <div className="mo-step" key={s.key}>{body}</div>;
      })}</div>
      <Why>{lumps === "without" ? "A typical month: months with a third paycheck or a bonus are left out of the average." : "Every month counts, third-paycheck and bonus months included."} Every 401(k) and HSA dollar is saved, never spent; health premiums are a need; reinvested investment income is income and saved; the mortgage principal is neutral (a liability becomes an asset, so it is in neither saved nor spent) while the interest is a housing need. <button className="linkish" onClick={() => drill({ k: "rate", name: "Savings rate" })}>How this rate is built</button></Why>
      <SplitBars m={m} per={per} k={k} typical={lumps === "without"} openFlow={() => drill({ k: "flow", name: "Income and outflows" })} />
    </> : <div className="empty">No income figures for this period.</div>}

    <details className="more"><summary>More: month by month, trends, vendors, capital items</summary>
    <FlowCard m={m} open={(mo) => drill({ k: "flow", name: "Income and outflows", month: mo })} />
    {(m.monthly?.length ?? 0) > 0 && <>
      <h2 id="sp-months">Month by month<small>tap a month</small></h2>
      <div className="card flush">
        <table className="mo-table">
          <thead><tr><th scope="col">Month</th><th scope="col">Gross</th><th scope="col">Tax</th><th scope="col">Spent</th><th scope="col">Left</th></tr></thead>
          <tbody>{m.monthly!.map((r) => <tr key={r.month} className={r.lump ? "lump tapr" : "tapr"} onClick={() => setMonth(r)}>
            <th scope="row" className="t"><button className="tap" onClick={(e) => { e.stopPropagation(); setMonth(r); }} aria-label={`${monthLabel(r.month)}: details`}>{monthLabel(r.month).replace(/ \d{4}$/, "")}{r.lump && <span className="chip warn">{(r.paychecks ?? 0) >= 3 ? "3 paychecks" : "one-off"}</span>}</button></th>
            <td>{fmtK(r.gross)}</td><td>{fmtK(r.taxes)}</td><td>{fmtK(r.spend)}</td><td className={r.left < 0 ? "flag" : ""}>{fmtK(r.left)}</td>
          </tr>)}
          <tr className="tot"><th scope="row" className="t">12-month total</th>
            <td>{fmtK(m.monthly!.reduce((s, r) => s + r.gross, 0))}</td><td>{fmtK(m.monthly!.reduce((s, r) => s + r.taxes, 0))}</td>
            <td>{fmtK(m.monthly!.reduce((s, r) => s + r.spend, 0))}</td><td>{fmtK(m.monthly!.reduce((s, r) => s + r.left, 0))}</td></tr></tbody>
        </table>
      </div>
      <Why>Totals, not averages. "3 paychecks" and "one-off" mark months whose pay ran well above a regular one.</Why>
    </>}

    <h2>Short term vs long term</h2>
    {m.trends.length ? <div className="card flush">
      <table className="mo-table">
        <thead><tr><th scope="col">{unit === "year" ? "Per year" : "Per month"}</th><th scope="col">30 days</th><th scope="col">3-mo avg</th><th scope="col">12-mo avg</th></tr></thead>
        <tbody>{m.trends.map((r) => { const u = vsUsual(r.d30, r.usual30, assume(m).usual), up = u.state === "above" && r.d30 - r.usual30 >= 100, down = u.state === "below" && r.usual30 - r.d30 >= 100; return <tr key={r.name} className="tapr" onClick={() => setCat(r.name)}>
          <th scope="row" className="t"><button className="tap" onClick={(e) => { e.stopPropagation(); setCat(r.name); }} aria-label={`${r.name}: details`}>{r.name}</button></th>
          <td className={up ? "flag" : down ? "okc" : ""}>{up && <span aria-hidden="true">▲ </span>}{down && <span aria-hidden="true">▼ </span>}{fmtK(r.d30 * k)}{(up || down) && <span className="mo-sr"> ({up ? "above" : "below"} usual {fmtK(r.usual30 * k)})</span>}</td>
          <td>{fmtK(r.m3 * k)}</td><td>{fmtK(r.m12 * k)}</td>
        </tr>; })}</tbody>
      </table>
      <Why>▲ or ▼ marks the last 30 days at least {assume(m).usual}% above or below usual (and by $100 or more). Usual is the average of the six 30-day periods before. Change the % in Settings.</Why>
    </div> : <div className="empty">No trend figures.</div>}

    {lines.length > 0 && <>
      <h2 id="sp-lines">Spending per month</h2>
      <div className="card flush"><HorizonChart lines={lines} /></div>
    </>}

    {(m.spend.merchants?.length ?? 0) > 0 && <>
      <h2>Top vendors<span className="meta"> last 12 months</span></h2>
      <VendorRows rows={m.spend.merchants!.slice(0, 8)} open={setVendor} />
      {m.spend.merchants!.length > 8 && <details className="more"><summary>All vendors ({m.spend.merchants!.length})</summary>
        <VendorRows rows={m.spend.merchants!.slice(8)} open={setVendor} />
      </details>}
      <Why>Per vendor, across every spending line; the small figure is the 3-month monthly pace. NCPT and the nanny are left out. Tap one for its page: the bars, and every charge.</Why>
    </>}

    {lines.length > 0 && <details className="more"><summary>All categories ({lines.length})</summary>
      <div className="card flush">{lines.map((l) => <LineRow key={l.key} l={l} band={assume(m).usual} k={k} open={() => setCat(l.name)} />)}</div>
    </details>}
    {(m.capital_items?.items.length ?? 0) > 0 && <>
      <button className="mo-tap-card" onClick={() => setCapital(true)} aria-label="Capital items left out of household spending. Open">
        <div className="card"><div className="mo-split"><b>Capital items</b><span>Left out of spending ›</span></div>
          <div className="meta">{m.capital_items!.items.length} {m.capital_items!.items.length === 1 ? "item" : "items"} · counted over time</div></div>
      </button>
      {capital && <Sheet title="Capital items" onClose={() => setCapital(false)}>
        <div className="card flush">
          {m.capital_items!.items.map((it, i) => <div className="mo-step" key={`${it.date}-${i}`}>
            <div className="mo-split"><b>{it.name}</b><b className="mo-num">{fmtFull(it.cost)}</b></div>
            <div className="meta">{shortDate(it.date)} · spread over {it.years} years</div>
            <div className="mo-split"><span>Counted per year</span><span className="mo-num">{fmtFull(it.yearly)}</span></div>
            <div className="mo-split"><span>Counted per month</span><span className="mo-num">{fmtFull(it.monthly)}</span></div>
          </div>)}
        </div>
      </Sheet>}
    </>}
    </details>
    </>}
    {sheet}
  </>;
}
