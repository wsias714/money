import { useState } from "react";
import "./moneyScreens.css";
import type { FlowBreakdown, MonthRow, MoneyFile, SpendLine, VendorTotal } from "./lib/moneyTypes.ts";
import type { Money } from "./lib/snapshot.ts";
import { Sheet } from "./Chrome.tsx";
import { monthLabel } from "./lib/moneyEngine.ts";
import { centsSaved, fmtFull, fmtK, LAYER_LABEL, shortDate, vsUsual, waterfallSteps } from "./lib/moneyFormat.ts";
import { assume } from "./lib/moneyEngine.ts";
import { Bar } from "./MoneyOverview.tsx";

type Per = "3m" | "12m";
type Unit = "month" | "year";   // every average is per month; "year" multiplies it by twelve and says so
const scaleFlow = (f: FlowBreakdown, k: number): FlowBreakdown => ({ gross: f.gross * k, taxes: f.taxes * k, pretax_savings: f.pretax_savings == null ? null : f.pretax_savings * k,
  needs: f.needs * k, discretionary: f.discretionary * k, left: f.left * k });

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
  const names = ["12 mo avg", "3 mo avg", "Last 30 days"];
  const top = Math.max(1, ...all, usual) * 1.1;
  const W = 340, H = 150, L = 20, R = 250, T = 14, B = 120;
  const x = (i: number) => L + ((R - L) * i) / 2, y = (v: number) => B - ((B - T) * v) / top;
  const path = (vs: number[]) => vs.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(" ");
  const aria = `Spending per month: ${names.map((n, i) => `${n} ${fmtK(all[i])}, needs ${fmtK(need[i])}`).join("; ")}; usual ${fmtK(usual)}`;
  return <svg className="mo-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={aria}>
    <line className="axis" x1={L} x2={R} y1={B} y2={B} />
    <line className="usual" x1={L} x2={R} y1={y(usual)} y2={y(usual)} />
    <path className="need" d={path(need)} />
    <path className="all" d={path(all)} />
    {all.map((v, i) => <circle key={`a${i}`} className="pt" cx={x(i)} cy={y(v)} r="3" />)}
    {need.map((v, i) => <circle key={`n${i}`} className="pt need" cx={x(i)} cy={y(v)} r="2.5" />)}
    {names.map((n, i) => <text key={n} x={x(i)} y={B + 16} textAnchor={i === 0 ? "start" : i === 2 ? "end" : "middle"}>{n}</text>)}
    <text x={R + 6} y={y(all[2]) + 4}>All {fmtK(all[2])}</text>
    <text x={R + 6} y={y(need[2]) + 4}>Needs {fmtK(need[2])}</text>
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

/** Vendor rows: name, 12-month total, 3-month monthly pace. Totals only; a tap (when given) opens the 12-month bars. */
function VendorRows({ rows, open }: { rows: VendorTotal[]; open?: (v: VendorTotal) => void }) {
  return <div className="card flush">{rows.map((v) => {
    const body = <><span className="t">{v.name}</span><span className="mo-num">{fmtK(v.n12)}<small> {fmtK(v.n3)}/mo now</small></span></>;
    return open && v.series?.length ? <button key={v.name} className="mo-row tap" onClick={() => open(v)} aria-label={`${v.name}: details`}><span className="mo-split">{body}</span></button>
      : <div className="mo-row" key={v.name}>{body}</div>;
  })}</div>;
}

/** One vendor: 12 months of bars with the totals. */
function VendorSheet({ v, months, onClose }: { v: VendorTotal; months: string[]; onClose: () => void }) {
  const series = v.series ?? [];
  const top = Math.max(1, ...series);
  return <Sheet title={v.name} onClose={onClose}>
    <div className="card flush">
      <div className="mo-row"><span className="t">12-month total</span><span className="mo-num">{fmtFull(v.n12)}</span></div>
      <div className="mo-row"><span className="t">12-month average<span className="meta"> per month</span></span><span className="mo-num">{fmtFull(v.n12 / 12)}</span></div>
      <div className="mo-row"><span className="t">3-month average<span className="meta"> per month</span></span><span className="mo-num">{fmtFull(v.n3)}</span></div>
    </div>
    {series.length > 0 && <>
      <h2>Month by month</h2>
      <div className="card"><div className="mo-bars" role="img" aria-label={`${v.name} by month, highest ${fmtFull(top)}`}>
        {series.map((x, i) => <i key={i} className={i === series.length - 1 ? "cur" : ""} data-h={Math.round((x / top) * 100)} />)}
      </div>
      {series.length === 12 && months.length === 12 && <div className="mo-split meta"><span>{monthLabel(months[0])}</span><span>{monthLabel(months[11])}: {fmtFull(series[11])}</span></div>}</div>
    </>}
    <p className="note">Totals over the last 12 full months for this vendor, across every spending line. NCPT and the nanny are left out.</p>
  </Sheet>;
}

/** One spending line: this month against usual, the averages both ways, 12 months of bars, and the recent charges that count in it. */
function CategorySheet({ m, name, recent, onClose }: { m: MoneyFile; name: string; recent: NonNullable<Money["recent"]>; onClose: () => void }) {
  const l = m.spend.lines.find((x) => x.name === name);
  const tr = m.trends.find((x) => x.name === name);
  const d30 = l?.n30 ?? tr?.d30 ?? 0, usual = l?.usual30 ?? tr?.usual30 ?? 0, a3 = l?.n3 ?? tr?.m3 ?? 0, a12 = l ? l.n12 / 12 : tr?.m12 ?? 0;
  const series = l?.series ?? [];
  const top = Math.max(1, ...series);
  const cats = new Set((l?.cats ?? []).map((c) => c.toLowerCase()));
  const charges = cats.size ? recent.filter((r) => cats.has(r.category.toLowerCase())).slice(0, 8) : [];
  const months = m.monthly?.map((r) => r.month) ?? [];
  const labels = series.length === 12 && months.length === 12 ? months : [];
  return <Sheet title={name} onClose={onClose}>
    <div className="card flush">
      <div className="mo-row"><span className="t">Last 30 days</span><span className="mo-num">{fmtFull(d30)}</span></div>
      <div className="mo-row"><span className="t">Usual for 30 days</span><span className="mo-num">{fmtFull(usual)}</span></div>
      <div className="mo-row"><span className="t">3-month average<span className="meta"> per month</span></span><span className="mo-num">{fmtFull(a3)}</span></div>
      <div className="mo-row"><span className="t">12-month average<span className="meta"> per month</span></span><span className="mo-num">{fmtFull(a12)}</span></div>
      <div className="mo-row"><span className="t">12-month total</span><span className="mo-num">{fmtFull(a12 * 12)}</span></div>
      <div className="mo-row"><span className="t">3-month pace<span className="meta"> annualized</span></span><span className="mo-num">{fmtFull(a3 * 12)}</span></div>
    </div>
    {series.length > 0 && <>
      <h2>Month by month</h2>
      <div className="card"><div className="mo-bars" role="img" aria-label={`${name} by month, highest ${fmtFull(top)}`}>
        {series.map((v, i) => <i key={i} className={i === series.length - 1 ? "cur" : ""} data-h={Math.round((v / top) * 100)} />)}
      </div>
      {labels.length > 0 && <div className="mo-split meta"><span>{monthLabel(labels[0])}</span><span>{monthLabel(labels[11])}: {fmtFull(series[11])}</span></div>}</div>
    </>}
    {(l?.merchants?.length ?? 0) > 0 && <>
      <h2>Top vendors<span className="meta"> last 12 months</span></h2>
      <VendorRows rows={l!.merchants!} />
    </>}
    {charges.length > 0 && <>
      <h2>Recent charges</h2>
      <div className="card flush">{charges.map((r) => <div className="mo-row" key={r.id}><span><span className="t">{r.merchant}</span><span className="meta"> · {shortDate(r.date)}</span></span><span className="mo-num">{fmtFull(Math.abs(r.amount ?? 0))}</span></div>)}</div>
    </>}
    {!l && <p className="note">Needs is everything that is not one of the ten lines: mortgage interest, insurance, utilities, taxes spread over the year.</p>}
  </Sheet>;
}

/** One month: where the gross came from, what went out, what was kept, and why it is called one-off pay. */
function MonthSheet({ r, regular, onClose }: { r: MonthRow; regular: number; onClose: () => void }) {
  const rate = r.gross - r.taxes > 0 ? Math.round((r.left / (r.gross - r.taxes)) * 100) : 0;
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
    <p className="note">{rate}% of after-tax income kept this month.{r.lump ? (r.paychecks ?? 0) >= 3 ? ` Three paychecks landed this month (pay is every other Friday, so two months a year have three). That is ${fmtFull(r.wages - regular)} above a regular month (${fmtFull(regular)}). It is real pay and it counts in the year; the typical-month figures leave it out so one month does not flatter them.` : ` One-off pay: this month's pay was ${fmtFull(r.wages - regular)} above a regular month (${fmtFull(regular)}), so it is left out of "regular pay".` : ""}{r.taxes > r.gross * 0.4 ? " Taxes this month include a payment made in cash, so the month looks poorer than it was." : ""}</p>
  </Sheet>;
}

/** Spending: where the top line goes, short vs long term, a horizon chart and category lines with their layers. */
export function MoneySpending({ m, recent = [], focusCat }: { m: MoneyFile; recent?: NonNullable<Money["recent"]>; focusCat?: string }) {
  const [per, setPer] = useState<Per>("3m");
  const [unit, setUnit] = useState<Unit>("month");
  const [cat, setCat] = useState<string | null>(focusCat ?? null);
  const [month, setMonth] = useState<MonthRow | null>(null);
  const [vendor, setVendor] = useState<VendorTotal | null>(null);
  const k = unit === "year" ? 12 : 1;
  const [lumps, setLumps] = useState<"without" | "with">("without");
  const raw = m.top_line[per]?.[lumps === "with" ? "with_lumps" : "without_lumps"];
  const flow = raw ? scaleFlow(raw, k) : raw;
  const lines = [...m.spend.lines].sort((a, b) => b.n30 / Math.max(1, b.usual30) - a.n30 / Math.max(1, a.usual30));
  const last30 = m.trends.reduce((s, r) => s + r.d30, 0), usual30 = m.trends.reduce((s, r) => s + r.usual30, 0);
  const vs = last30 - usual30;
  const f3 = m.top_line["3m"].without_lumps, f12 = m.top_line["12m"].without_lumps;
  return <>
    <div className="mo-tiles t2">
      <div className="mo-tile"><span>Last 30 days</span><b>{fmtK(last30)}</b><em className={vs > 0 ? "down" : "up"}>{vs > 0 ? "+" : "−"}{fmtK(Math.abs(vs))} vs usual</em></div>
      <div className="mo-tile"><span>Saved of regular pay</span><b>{centsSaved(f3)}%</b><em>3-mo avg; 12-mo avg {centsSaved(f12)}%</em></div>
    </div>
    <h2>Where the top line goes</h2>
    <Seg label="Period" value={per} set={setPer} opts={[["3m", "Last 3 months"], ["12m", "Last 12 months"]]} />
    <Seg label="Months counted" value={lumps} set={setLumps} opts={[["without", "Typical month"], ["with", "All months"]]} />
    <Seg label="Units" value={unit} set={setUnit} opts={[["month", "Monthly average"], ["year", "Annualized"]]} />
    {flow && flow.gross > 0 ? <>
      <div className="mo-split meta hdr"><span>{unit === "year" ? "Per year (monthly average × 12)" : "Average per month"}, {per === "3m" ? "last 3 months" : "last 12 months"}</span></div>
      <div className="card flush">{waterfallSteps(flow).map((s) => <div className="mo-step" key={s.key}>
        <div className="mo-split"><span>{s.label}</span><span className="mo-num">{fmtK(s.value)} <small>{Math.round((s.value / flow.gross) * 100)}%</small></span></div>
        <Bar from={s.from} value={s.value} max={flow.gross} tone={s.kind === "total" ? "" : s.kind === "kept" ? "ok" : "muted"}
          label={`${s.label} ${fmtK(s.value)}, ${Math.round((s.value / flow.gross) * 100)} percent of gross`} />
      </div>)}</div>
      <p className="note">Of each gross dollar, about {centsSaved(flow)}¢ is saved. {lumps === "without" ? "A typical month: months with a third paycheck or a bonus are left out of the average." : "Every month counts, third-paycheck and bonus months included."} Saving from pay into a 401(k) or HSA is not in this figure.</p>
    </> : <div className="empty">No income figures for this period.</div>}

    {(m.monthly?.length ?? 0) > 0 && <>
      <h2>Month by month<small>tap a month</small></h2>
      <div className="card flush">
        <table className="mo-table">
          <thead><tr><th scope="col">Month</th><th scope="col">Gross</th><th scope="col">Tax</th><th scope="col">Spent</th><th scope="col">Left</th></tr></thead>
          <tbody>{m.monthly!.map((r) => <tr key={r.month} className={r.lump ? "lump" : ""}>
            <th scope="row" className="t"><button className="tap" onClick={() => setMonth(r)} aria-label={`${monthLabel(r.month)}: details`}>{monthLabel(r.month).replace(/ \d{4}$/, "")}{r.lump && <span className="chip warn">{(r.paychecks ?? 0) >= 3 ? "3 paychecks" : "one-off"}</span>}</button></th>
            <td>{fmtK(r.gross)}</td><td>{fmtK(r.taxes)}</td><td>{fmtK(r.spend)}</td><td className={r.left < 0 ? "flag" : ""}>{fmtK(r.left)}</td>
          </tr>)}
          <tr className="tot"><th scope="row" className="t">12-month total</th>
            <td>{fmtK(m.monthly!.reduce((s, r) => s + r.gross, 0))}</td><td>{fmtK(m.monthly!.reduce((s, r) => s + r.taxes, 0))}</td>
            <td>{fmtK(m.monthly!.reduce((s, r) => s + r.spend, 0))}</td><td>{fmtK(m.monthly!.reduce((s, r) => s + r.left, 0))}</td></tr></tbody>
        </table>
      </div>
      <p className="note">Totals, not averages. "3 paychecks" and "one-off" mark months whose pay ran well above a regular one.</p>
    </>}

    <h2>Short term vs long term</h2>
    {m.trends.length ? <div className="card flush">
      <table className="mo-table">
        <thead><tr><th scope="col">{unit === "year" ? "Per year" : "Per month"}</th><th scope="col">30 days</th><th scope="col">3-mo avg</th><th scope="col">12-mo avg</th></tr></thead>
        <tbody>{m.trends.map((r) => { const u = vsUsual(r.d30, r.usual30, assume(m).usual), up = u.state === "above" && r.d30 - r.usual30 >= 100, down = u.state === "below" && r.usual30 - r.d30 >= 100; return <tr key={r.name}>
          <th scope="row" className="t"><button className="tap" onClick={() => setCat(r.name)} aria-label={`${r.name}: details`}>{r.name}</button></th>
          <td className={up ? "flag" : down ? "okc" : ""}>{up && <span aria-hidden="true">▲ </span>}{down && <span aria-hidden="true">▼ </span>}{fmtK(r.d30 * k)}{(up || down) && <span className="mo-sr"> ({up ? "above" : "below"} usual {fmtK(r.usual30 * k)})</span>}</td>
          <td>{fmtK(r.m3 * k)}</td><td>{fmtK(r.m12 * k)}</td>
        </tr>; })}</tbody>
      </table>
      <p className="note">▲ or ▼ marks the last 30 days at least {assume(m).usual}% above or below usual (and by $100 or more). Usual is the average of the six 30-day periods before. Change the % in Settings.</p>
    </div> : <div className="empty">No trend figures.</div>}

    {lines.length > 0 && <>
      <h2>Spending per month</h2>
      <div className="card flush"><HorizonChart lines={lines} /></div>
    </>}

    {(m.spend.merchants?.length ?? 0) > 0 && <>
      <h2>Top vendors<span className="meta"> last 12 months</span></h2>
      <VendorRows rows={m.spend.merchants!.slice(0, 8)} open={setVendor} />
      {m.spend.merchants!.length > 8 && <details className="more"><summary>All vendors ({m.spend.merchants!.length})</summary>
        <VendorRows rows={m.spend.merchants!.slice(8)} open={setVendor} />
      </details>}
      <p className="note">Per vendor, across every spending line; the small figure is the 3-month monthly pace. NCPT and the nanny are left out. Tap one for its 12 months.</p>
    </>}

    {lines.length > 0 && <details className="more"><summary>All categories ({lines.length})</summary>
      <div className="card flush">{lines.map((l) => <LineRow key={l.key} l={l} band={assume(m).usual} k={k} open={() => setCat(l.name)} />)}</div>
    </details>}
    {cat && <CategorySheet m={m} name={cat} recent={recent} onClose={() => setCat(null)} />}
    {vendor && <VendorSheet v={vendor} months={m.monthly?.map((r) => r.month) ?? []} onClose={() => setVendor(null)} />}
    {month && <MonthSheet r={month} regular={median((m.monthly ?? []).filter((r) => !r.lump).map((r) => r.wages))} onClose={() => setMonth(null)} />}
  </>;
}
