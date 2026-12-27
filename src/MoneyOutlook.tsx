/* Plan > Outlook: cash ahead, a few dials that redraw it, where each payment goes, and the projects. The dials are a what-if laid
   over the saved plan (lib/whatIf.ts); only the savings target saves, as it always has. All maths is in lib/. */
import { useState } from "react";
import "./MoneyPlan.css";
import type { MoneyFile, PlanItem, PlanState } from "./lib/moneyTypes.ts";
import MoneyProjects from "./MoneyProjects.tsx";
import { activePlans, cashBand, defaultPlanYear, itemIndex, itemMonth, isThisMonth, lineIndex, planFor, yearSummary } from "./lib/moneyEngine.ts";
import { arrivalPicks, cashPath, lowest, matchSteps, type PathRow } from "./lib/whereItGoes.ts";
import { applyWhatIf, isWhatIf, NO_WHATIF, spendStep, stepBuy, toggle, type WhatIf } from "./lib/whatIf.ts";
import { Sheet } from "./Chrome.tsx";
import type { Go } from "./Chrome.tsx";
import { Fold, Why } from "./Fold.tsx";
import { WhereItGoesCard } from "./WhereItGoes.tsx";
import type { Sender } from "./Answer.tsx";
import { axisMoney, fmtFull, fmtK, monthYear, niceTicks } from "./lib/moneyFormat.ts";

type P = { m: MoneyFile; plan: PlanState; setPlan: (p: PlanState) => void; go?: (g: Go) => void; send?: Sender; can?: boolean; canTick?: boolean };

function Seg<T extends string | number>({ value, opts, set, label }: { value: T; opts: [T, string][]; set: (v: T) => void; label: string }) {
  return <div className="mo-seg" role="group" aria-label={label}>{opts.map(([k, l]) => <button key={String(k)} aria-pressed={value === k} onClick={() => set(k)}>{l}</button>)}</div>;
}

/** Cash at each month end with a money scale, the floor, and the saved plan behind it while a dial is turned. */
function CashChart({ rows, floor, low, saved }: { rows: PathRow[]; floor: number; low?: number[]; saved?: number[] }) {
  const vals = rows.map((r) => r.cash).concat(low ?? [], saved ?? []);
  const ticks = niceTicks(Math.min(0, ...vals), Math.max(floor, ...vals), 4), lo = ticks[0], hi = ticks[ticks.length - 1];
  const W = 340, L = 38, R = 8, T = 16, B = 140;
  const y = (v: number) => B - ((v - lo) / (hi - lo || 1)) * (B - T), x = (i: number) => L + (i * (W - L - R)) / Math.max(1, rows.length - 1);
  const at = rows.indexOf(lowest(rows)), min = rows[at], every = rows.length > 14 ? 6 : 3;
  const line = (a: number[]) => a.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const newYear = (i: number) => i === 0 || rows[i - every].month.slice(0, 4) !== rows[i].month.slice(0, 4);
  return <svg className="mp-cash" viewBox={`0 0 ${W} 160`} role="img" aria-label={`Cash ahead: lowest ${fmtFull(min.cash)} at the end of ${monthYear(min.month)}, floor ${fmtFull(floor)}`}>
    {ticks.map((t) => <g key={t}><line className="grid" x1={L} x2={W - R} y1={y(t)} y2={y(t)} /><text x={L - 5} y={y(t) + 3.5} textAnchor="end">{axisMoney(t, ticks[1] - ticks[0])}</text></g>)}
    {rows.map((r, i) => (i % every === 0 ? <text key={r.month} x={x(i)} y="154" textAnchor={i === 0 ? "start" : i >= rows.length - 1 ? "end" : "middle"}>{newYear(i) ? monthYear(r.month) : monthYear(r.month).slice(0, 3)}</text> : null))}
    {low && <polygon className="band" points={`${line(rows.map((r) => r.cash))} ${line(low).split(" ").reverse().join(" ")}`} />}
    <line className="floor" x1={L} x2={W - R} y1={y(floor)} y2={y(floor)} />
    {saved && <polyline className="saved" points={line(saved)} />}
    <polyline className="cash" points={line(rows.map((r) => r.cash))} />
    <circle className={min.cash < floor ? "low bad" : "low"} cx={x(at)} cy={y(min.cash)} r="4" />
    <text className="lowt" x={Math.max(L + 18, Math.min(W - 24, x(at)))} y={Math.max(11, y(min.cash) - 9)} textAnchor="middle">{fmtK(min.cash)}</text>
  </svg>;
}

function Step({ label, less, more, value, canLess = true, canMore = true, signs = ["−", "+"], names = ["less", "more"] }: { label: string; less: () => void; more: () => void; value: string; canLess?: boolean; canMore?: boolean; signs?: [string, string]; names?: [string, string] }) {
  return <span className="mp-ctl mp-step"><button aria-label={`${label}: ${names[0]}`} disabled={!canLess} onClick={less}>{signs[0]}</button><b aria-live="polite">{value}</b><button aria-label={`${label}: ${names[1]}`} disabled={!canMore} onClick={more}>{signs[1]}</button></span>;
}
const MONTH = { signs: ["‹", "›"], names: ["earlier", "later"] } as { signs: [string, string]; names: [string, string] };

/** Add a plan, or change one: the name and amount are typed once; the month moves with the arrows. */
function PlanSheet({ m, plan, setPlan, item, start, close }: { m: MoneyFile; plan: PlanState; setPlan: (p: PlanState) => void; item?: PlanItem; start?: { amt: number; at: number }; close: (added: boolean) => void }) {
  const path = cashPath(m, plan), first = m.current?.month ? 0 : 1;
  const [name, setName] = useState(item?.name ?? ""), [amt, setAmt] = useState(item ? String(item.amt) : start?.amt ? String(start.amt) : "");
  // where it sits on the cash path; -1: a month already past, or beyond the forecast
  const [at, setAt] = useState(() => (!item ? start?.at ?? 1 : isThisMonth(m, item) ? 0 : itemIndex(m, item) < 0 ? -1 : itemIndex(m, item) + 1)), [on, setOn] = useState(item?.on ?? true);
  const a = Number(amt), ok = name.trim() !== "" && amt.trim() !== "" && Number.isFinite(a) && a > 0;
  const save = () => {
    const made: PlanItem = { id: item?.id ?? plan.next_id, name: name.trim().slice(0, 60), amt: Math.round(a), on, m: at < 0 ? item!.m : Math.max(0, at - 1), ym: at < 0 ? item!.ym : path[at].month };
    setPlan(item ? { ...plan, plans: plan.plans.map((x) => (x.id === item.id ? made : x)) } : { ...plan, plans: [...plan.plans, made], next_id: plan.next_id + 1 });
    close(!item);
  };
  return <Sheet title={item ? item.name : "Add a plan"} onClose={() => close(false)}>
    <div className="card">
      <label className="mp-field">What it is<input className="ans" type="text" placeholder="e.g. new sofa" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} /></label>
      <label className="mp-field">Amount, dollars<input className="ans" type="number" inputMode="numeric" min="1" value={amt} onChange={(e) => setAmt(e.target.value)} /></label>
      <div className="mp-line"><span>Month</span><Step {...MONTH} label="Month" value={monthYear(at < 0 ? itemMonth(m, item!) : path[at].month)} canLess={at > first} canMore={at < path.length - 1} less={() => setAt(at - 1)} more={() => setAt(Math.max(first, at + 1))} /></div>
      <button className="mp-switch" role="switch" aria-checked={on} onClick={() => setOn(!on)}><span className="mp-chk">{on ? "✓" : ""}</span><span><b>Count it</b><br /><small className="meta">Off keeps it in the list and out of the figures</small></span></button>
    </div>
    <div className="row"><button className="primary" disabled={!ok} onClick={save}>Save to my plan</button>{item && <button onClick={() => { setPlan({ ...plan, plans: plan.plans.filter((x) => x.id !== item.id) }); close(false); }}>Remove</button>}</div>
    <p className="note">For something with several payments or a quote, ask Claude to make a project plan.</p>
  </Sheet>;
}

/** One month: what came in, what went out, what is left in checking. The rows add up. */
function MonthSheet({ m, x, path, walk, band, go, close }: { m: MoneyFile; x: { m: MoneyFile; plan: PlanState }; path: PathRow[]; walk: number; band: number[] | undefined; go?: (g: Go) => void; close: () => void }) {
  const r = path[walk], from = walk > 0 ? path[walk - 1] : null, arr = walk > 0 ? m.income.arrivals.filter((a) => a.month === r.month) : [];
  const mine = x.plan.plans.filter((p) => p.on && itemMonth(m, p) === r.month);
  const lines = activePlans(x.m).flatMap((p) => p.lines.filter((l) => !l.in && l.remaining > 0 && lineIndex(m, l) === walk - 1).map((l) => ({ name: p.name, label: l.label, amt: l.remaining })));
  const steps = walk === 0 ? matchSteps(x.m).loose : [];   // tax to-dos no plan carries: taken off in the month in progress
  const out = mine.reduce((s, p) => s + p.amt, 0) + lines.reduce((s, l) => s + l.amt, 0) + steps.reduce((s, r) => s + (r.move ?? 0), 0), into = walk === 0 ? m.current?.lump_net ?? 0 : arr.reduce((s, a) => s + a.net, 0);
  const start = from ? from.checking : m.cash_now, regular = r.checking + r.moved - start - into + out, match = walk > 0 && r.month.endsWith("-01") && m.income.match_january > 0;
  return <Sheet title={monthYear(r.month)} onClose={close}>
    <div className="card flush">
      <div className="mo-row"><span className="t">{from ? `Checking at the end of ${monthYear(from.month)}` : "In checking now"}</span><span className="mo-num">{fmtFull(start)}</span></div>
      {into > 0 && <div className="mo-row"><span className="t">{walk > 0 ? arr.map((a) => a.kind).join(" and ") : arrivalPicks(m)[0].kind}, after tax</span><span className="mo-num">+{fmtFull(into)}</span></div>}
      <div className="mo-row"><span className="t">Regular pay less spending<span className="meta"> bills and estimated tax included</span></span><span className="mo-num">{regular >= 0 ? "+" : ""}{fmtFull(regular)}</span></div>
      {mine.map((p) => <div className="mo-row" key={p.id}><span className="t">{p.name}<span className="meta"> {p.id === -1 ? "this what-if" : "your plan"}</span></span><span className="mo-num">−{fmtFull(p.amt)}</span></div>)}
      {lines.map((l, i) => <div className="mo-row" key={i}><span className="t">{l.name}<span className="meta"> {l.label}</span></span><span className="mo-num">−{fmtFull(l.amt)}</span></div>)}
      {steps.map((s) => <div className="mo-row" key={s.id}><span className="t">{s.account}<span className="meta"> tax to-do</span></span><span className="mo-num">−{fmtFull(s.move ?? 0)}</span></div>)}
      {r.moved > 0.5 && <div className="mo-row"><span className="t">To the brokerage</span><span className="mo-num">−{fmtFull(r.moved)}</span></div>}
      <div className="mo-row"><span className="t">Checking at the end of {monthYear(r.month)}</span><b className={`mo-num ${r.checking < m.floor ? "down" : ""}`}>{fmtFull(r.checking)}</b></div>
    </div>
    <div className="card flush">
      <div className="mo-row"><span className="t">Could spend more by then<span className="meta"> and stay above the floor</span></span><span className="mo-num">{fmtFull(r.free)}</span></div>
      {walk > 0 && band?.[walk - 1] != null && <div className="mo-row"><span className="t">In a bad stretch<span className="meta"> 1 in 10; cash and newly invested together</span></span><span className="mo-num">{fmtFull(band[walk - 1])}</span></div>}
      {match && <div className="mo-row"><span className="t">401(k) match invested<span className="meta"> not cash</span></span><span className="mo-num">{fmtFull(m.income.match_january)}</span></div>}
    </div>
    <div className="row"><button onClick={() => { close(); go?.({ tab: "spending", flow: "flow" }); }}>Income and outflows behind it ›</button></div>
  </Sheet>;
}

export default function Outlook({ m, plan, setPlan, go, send, can, canTick, w, setW }: P & { w: WhatIf; setW: (w: WhatIf) => void }) {
  const [hz, setHz] = useState<12 | 24>(12), [walk, setWalk] = useState<number | null>(null);
  const [sheet, setSheet] = useState<{ item?: PlanItem; start?: { amt: number; at: number } } | null>(null);
  const trying = isWhatIf(w), x = applyWhatIf(m, plan, w), path = cashPath(x.m, x.plan), rows = path.slice(0, hz + 1);
  const min = lowest(rows), spare = path[0].free, safe = path[0].moved, under = m.floor - min.cash;
  const band = cashBand(m, rows.slice(1).map((r) => r.cash))?.low;
  const which = defaultPlanYear(m), y = yearSummary(planFor(x.m, which), x.plan), yearLabel = planFor(m, which).year.label;
  const projects = (m.project_plans ?? []).filter((p) => p.status === "active" || p.status === "idea").map((p) => ({ key: `p:${p.id}`, name: p.name, on: p.status === "active", amt: p.lines.reduce((s, l) => s + (l.in ? 0 : l.remaining), 0) }));
  const things = [...projects, ...plan.plans.map((p) => ({ key: `m:${p.id}`, name: p.name, on: p.on, amt: p.amt }))];
  const counted = things.filter((t) => w.on[t.key] ?? t.on).length;
  const landing = arrivalPicks(m)[0];
  const chipsFor = (r: PathRow, i: number) => {
    const chips: [string, string][] = [];
    if (i === 0 && landing.kind) chips.push(["ok", landing.kind]);
    if (i > 0) for (const a of m.income.arrivals) if (a.month === r.month) chips.push(["ok", a.kind]);
    if (i > 0 && r.month.endsWith("-01") && m.income.match_january > 0) chips.push(["", "401(k) match"]);
    for (const p of x.plan.plans) if (p.on && itemMonth(m, p) === r.month) chips.push(["warn", p.id === -1 ? "What-if" : p.name]);
    for (const p of activePlans(x.m)) if (p.lines.some((l) => !l.in && l.remaining > 0 && lineIndex(m, l) === i - 1)) chips.push(["warn", p.name]);
    return chips;
  };
  const far = (v: 12 | 24) => { setHz(v); if (w.buyAt > v) setW({ ...w, buyAt: v }); };
  return <>
    <div>
    <h2 className="mp-cashhead">Cash ahead{trying ? <span className="mp-try"><span className="chip warn">What-if, not saved</span><button className="btn" onClick={() => setW(NO_WHATIF)}>Reset</button></span> : <button className="lnk" onClick={() => far(hz === 12 ? 24 : 12)}>Show {hz === 12 ? 24 : 12} months</button>}</h2>
    <div className="card mp-stay">
      <CashChart rows={rows} floor={m.floor} low={band && [rows[0].cash, ...band]} saved={trying ? cashPath(m, plan).slice(0, hz + 1).map((r) => r.cash) : undefined} />
      <div className="meta mp-key">{trying && <><span><i />What-if</span><span><i className="saved" />Your plan</span></>}<span><i className="floor" />{fmtK(m.floor)} floor</span>{band && <span><i className="band" />1-in-10 bad stretch</span>}</div>
      <div className="mp-answer" role="status">{under > 0
        ? <><b className="bad">Cash falls to {fmtK(min.cash)} in {monthYear(min.month)}, {fmtK(under)} under your floor.</b> Nothing is safe to spend or invest.</>
        : <><b>Lowest: {monthYear(min.month)}, {fmtK(min.cash)}.</b> {fmtK(spare)} to spare.<Why>You could spend {fmtK(spare)} more and stay above your floor.{safe >= 1 ? <> Or leave your {fmtK(m.ceiling)} ceiling in checking and invest {fmtK(safe)}.</> : <> Nothing to invest yet.</>}</Why></>}</div>
    </div>

    <h2>Try a change<small>redraws the chart</small></h2>
    <div className="card mp-dials">
      <div className="mp-dial mp-dialrow"><span><b>What if we spend</b><small className="meta block">something extra, once</small></span>
        <Step label="Extra spending" value={fmtK(w.buy)} canLess={w.buy > 0} less={() => setW({ ...w, buy: stepBuy(w.buy, -1) })} more={() => setW({ ...w, buy: stepBuy(w.buy, 1) })} /></div>
      {w.buy > 0 && <div className="mp-dialrow mp-dialsub"><button className="lnk" onClick={() => setSheet({ start: { amt: w.buy, at: w.buyAt } })}>Keep as a plan</button>
        <Step {...MONTH} label="Month" value={monthYear(path[Math.min(w.buyAt, path.length - 1)].month)} canLess={w.buyAt > (m.current?.month ? 0 : 1)} canMore={w.buyAt < hz} less={() => setW({ ...w, buyAt: w.buyAt - 1 })} more={() => setW({ ...w, buyAt: w.buyAt + 1 })} /></div>}
      <div className="mp-dial"><div className="mo-split"><b>Everyday spending</b><small>{w.spend === 0 ? "as usual" : `${fmtK(spendStep(m))} a month ${w.spend < 0 ? "less" : "more"}`}</small></div>
        <Seg label="Everyday spending" value={w.spend} opts={[[-1, "10% less"], [0, "Usual"], [1, "10% more"]]} set={(spend) => setW({ ...w, spend })} /></div>
      {projects.length > 0 && <div className="mp-dial"><div className="mo-split"><b>Project costs</b><small>each project's own range</small></div>
        <Seg label="Project costs" value={w.cost} opts={[["low", "Low"], ["likely", "Likely"], ["high", "High"]]} set={(cost) => setW({ ...w, cost })} /></div>}
      {things.length > 0 && <details className="mp-dial mp-things"><summary><span><b>What counts</b><small className="meta block">{counted} of {things.length} projects and plans</small></span></summary>
        {things.map((t) => { const on = w.on[t.key] ?? t.on; return <button key={t.key} className="mp-switch" role="switch" aria-checked={on} onClick={() => setW(toggle(w, t.key, t.on))}><span className="mp-chk">{on ? "✓" : ""}</span><span className="mp-swname">{t.name}{on !== t.on && <small className="meta block">what-if only</small>}</span><span className="mo-num">{fmtK(t.amt)}</span></button>; })}
      </details>}
      <div className="mp-dial mp-dialrow"><span><b>Savings target</b><small className="meta block">saves to your plan</small></span>
        <Step label="Savings target" value={`${plan.target}%`} canLess={plan.target > 0} canMore={plan.target < 90} less={() => setPlan({ ...plan, target: Math.max(0, plan.target - 5) })} more={() => setPlan({ ...plan, target: Math.min(90, plan.target + 5) })} /></div>
      <div className="meta">{yearLabel} this way is <span className={y.left >= 0 ? "ok" : "bad"}>{y.left >= 0 ? `${fmtK(y.left)} over` : `${fmtK(-y.left)} short of`}</span> the target.</div>
    </div>
    </div>

    <WhereItGoesCard m={x.m} plan={x.plan} send={canTick ? send : undefined} can={can} trying={trying} />

    <MoneyProjects m={m} plan={plan} months={hz} cas={w.cost} send={send} can={can} mine={plan.plans} openMine={(item) => setSheet({ item })} add={() => setSheet({})} />

    <Fold title="Month by month" sub={`checking at each month end, ${hz} months`}>
      <div className="card">
        {rows.map((r, i) => { const chips = chipsFor(r, i); return <button className="mp-cal tap" key={r.month} onClick={() => setWalk(i)} aria-label={`${monthYear(r.month)}: checking ${fmtK(r.checking)} at month end${r.moved >= 50 ? `, ${fmtK(r.moved)} to the brokerage` : ""}. Open`}>
          <span className="mp-mon">{monthYear(r.month)}</span>
          <span className="mp-mid">{chips.length ? chips.map(([c, t], j) => <span key={j} className={`chip ${c}`}>{t}</span>) : <span className="meta">usual month</span>}</span>
          <b className={r.checking < m.floor ? "bad" : ""}>{fmtK(r.checking)}{r.moved >= 50 && <small className="meta block">{fmtK(r.moved)} to brokerage</small>}</b>
        </button>; })}
      </div>
      <Why>A month sends to the brokerage only what no later month needs. Money over your {fmtK(m.ceiling)} ceiling that a coming bill will use stays in checking.</Why>
    </Fold>

    {((m.pay_growth?.years.length ?? 0) > 0 || m.income.arrivals.length > 0) && <Fold title="Bonus, LTIP and pay by year">
      {m.income.arrivals.length > 0 && <div className="card flush">
        {m.income.arrivals.map((a) => <div className="mo-row" key={`${a.kind}-${a.month}`}><span><span className="t">{monthYear(a.month)} {a.kind}</span><span className="meta"> · {fmtK(a.gross)} before tax</span></span><span className="mo-num">{fmtK(a.net)}</span></div>)}
        {m.income.match_january > 0 && <div className="mo-row"><span className="t">January employer match<span className="meta"> straight into the 401(k)</span></span><span className="mo-num">{fmtK(m.income.match_january)}</span></div>}
      </div>}
      {(m.pay_growth?.years.length ?? 0) > 0 && <>
        <div className="card flush mp-pay-growth">
          <div className="mp-pay-head"><span>Year</span><span>Salary</span><span>Bonus</span><span>LTIP</span><span>Total</span></div>
          {[...m.pay_growth!.years].reverse().map((r) => <div className="mp-pay-row" key={r.year}>
            <span>{r.year}<small>{r.year < Number(m.year.label) ? "paid" : r.year === Number(m.year.label) ? "this year" : "expected"}</small></span>
            <span>{fmtK(r.salary)}</span><span>{fmtK(r.bonus)}</span><span>{fmtK(r.ltip)}</span><b>{fmtK(r.total)}<small>{r.change == null ? "" : `${r.change >= 0 ? "+" : "−"}${Math.abs(r.change).toFixed(1)}%`}</small></b>
          </div>)}
        </div>
        <Why>Before tax, from the official pay grid on the desk. Change is against the prior year.</Why>
      </>}
    </Fold>}
    <p className="note">An estimate: the desk's forecast, less your plans.</p>

    {walk != null && path[walk] && <MonthSheet m={m} x={x} path={path} walk={walk} band={band} go={go} close={() => setWalk(null)} />}
    {sheet && <PlanSheet m={m} plan={plan} setPlan={setPlan} item={sheet.item} start={sheet.start} close={(added) => { if (added && sheet.start) setW({ ...w, buy: 0 }); setSheet(null); }} />}
  </>;
}
