/* Plan: Spend, Balance, Tax room, Mix and Outlook, ported from the Money prototype. All maths is in
   lib/moneyEngine.ts; this file only draws and edits the plan state (held by the Money shell until sent). */
import { useState } from "react";
import "./MoneyPlan.css";
import type { MoneyFile, PlanState } from "./lib/moneyTypes.ts";
import MoneyProjects from "./MoneyProjects.tsx";
import {
  activePlans, atCase, type Case, lineIndex, allocationFlags, assume, allocGroups, balanceSolve, cashBand, budgetsInForce, lumpSplit, oneOffPay, deferral, planFor, defaultPlanYear, projectsInYear, fmtK, fmtPct, isThisMonth, itemIndex, keepPick, itemMonth, monthLabel, restOfMonth, scoredLines, simulate, spentNow, surplus, taxRoom, yearSummary, DEFAULT_RATING,
} from "./lib/moneyEngine.ts";
import { Bar } from "./MoneyOverview.tsx";
import { Sheet } from "./Chrome.tsx";
import MoneyTaxLevers from "./MoneyTaxLevers.tsx";
import MoneyDeferrals from "./MoneyDeferrals.tsx";
import { NetWorth } from "./MoneyNetWorth.tsx";
import type { Sender } from "./Answer.tsx";
import { fmtFull, localDay, shortDate } from "./lib/moneyFormat.ts";
import { bonusCaveat } from "./lib/taxCaveat.ts";
import { moneyTaxPayment, moneyTaxRemove, moneyTaxStub } from "./lib/inbox.ts";

type View = "spend" | "bal" | "tax" | "mix" | "out" | "nw";
const VIEWS: [View, string][] = [["spend", "Spend"], ["bal", "Balance"], ["tax", "Tax"], ["mix", "Mix"], ["out", "Outlook"], ["nw", "Net worth"]];
import type { Go } from "./Chrome.tsx";
type P = { m: MoneyFile; plan: PlanState; setPlan: (p: PlanState) => void; go?: (g: Go) => void; send?: Sender; can?: boolean };

const numIn = (s: string) => { const v = Number(s); return s.trim() === "" || !Number.isFinite(v) ? null : v; };
const sumOf = (a: number[]) => a.reduce((s, v) => s + v, 0);

function Seg<T extends string | number>({ value, opts, set, label }: { value: T; opts: [T, string][]; set: (v: T) => void; label: string }) {
  return <div className="mo-seg" role="group" aria-label={label}>
    {opts.map(([k, l]) => <button key={String(k)} aria-pressed={value === k} onClick={() => set(k)}>{l}</button>)}
  </div>;
}

/** The whole year line by line, this year beside next, from pay before tax down to what is over or short of the target. */
function HowSheet({ m, shown, plan, onClose, go }: { m: MoneyFile; shown: MoneyFile; plan: PlanState; onClose: () => void; go?: (g: Go) => void }) {
  const years = (m.next_year ? [m, planFor(m, "next")] : [m]).map((x) => {
    const y = yearSummary(x, plan), p = x.year.parts;
    const before = p ? p.salary + p.ltip + p.bonus + p.ncpt + p.awt + p.invest + p.employer : 0;
    const spent = y.usual + (p?.health ?? 0), saved = before - (p?.taxes ?? 0) - spent - y.neutral - y.planned;
    return { label: x.year.label, y, p, before, spent, saved };
  });
  type Col = (typeof years)[number];
  const whole = years.every((c) => c.p);
  const rows: [string, (c: Col) => number, string?][] = whole ? [
    ["Salary", (c) => c.p!.salary], ["LTIP, paid in March", (c) => c.p!.ltip], ["Cash bonus, paid Dec 31", (c) => c.p!.bonus],
    ["NCPT pay and 401(k)", (c) => c.p!.ncpt], ["AWT net", (c) => c.p!.awt], ["Dividends and interest", (c) => c.p!.invest],
    ["Employer 401(k) and HSA", (c) => c.p!.employer], ["Total before tax", (c) => c.before, "sum"],
    ["Taxes", (c) => -c.p!.taxes], ["After tax", (c) => c.before - c.p!.taxes, "sum"],
    ["Spending and health premiums", (c) => -c.spent], ["Mortgage principal, not counted", (c) => -c.y.neutral],
    ["Your plans", (c) => -c.y.items], ["Project payments", (c) => -c.y.projects], ["Saved", (c) => c.saved, "sum"],
    [`${plan.target}% savings target`, (c) => -c.y.goal],
  ] : [
    ["Regular take-home pay", (c) => c.y.income], ["Saved before it reaches the bank", (c) => c.y.auto], ["Mortgage principal, not counted", (c) => -c.y.neutral],
    ["Usual spending", (c) => -c.y.usual], [`${plan.target}% savings target`, (c) => -c.y.goal], ["Your plans", (c) => -c.y.items], ["Project payments", (c) => -c.y.projects]];
  const paid = projectsInYear(shown), source = shown.year.parts?.ncpt_source;
  return <Sheet title={`How ${shown.year.label} is worked out`} onClose={onClose}>
    <table className="mp-how">
      <thead><tr><th />{years.map((c) => <th key={c.label}>{c.label}</th>)}</tr></thead>
      <tbody>{rows.map(([name, f, kind]) => <tr key={name} className={kind}><td>{name}</td>{years.map((c) => <td key={c.label}>{fmtK(f(c))}</td>)}</tr>)}</tbody>
      <tfoot><tr><td>Over (negative is short)</td>{years.map((c) => <td key={c.label}>{fmtK(c.y.left)}</td>)}</tr></tfoot>
    </table>
    {whole && <p className="note">Each amount counts in the year it is paid. Taxes are the desk's estimate for the year. {shown.year.label} NCPT pay is {source === "plan" ? "the practice's own plan" : source === "carried" ? `the practice's ${shown.year.parts?.ncpt_plan_from ?? "last"} plan, repeated unchanged until it publishes one for ${shown.year.label}` : "a placeholder forecast: NCPT has not published a plan for it"}.</p>}
    {go && <div className="row"><button onClick={() => go({ tab: "spending" })}>Spending ›</button><button onClick={() => go({ tab: "assets", view: "bs" })}>NCPT and AWT ›</button></div>}
    <h2>Project payments in {shown.year.label}</h2>
    <div className="card">
      {paid.length === 0 && <div className="meta">None.</div>}
      {paid.map((x, i) => <div className="mo-row" key={i}><span className="mo-who"><span className="t">{x.plan}</span><span className="meta">{x.label} · {monthLabel(x.date.slice(0, 7))}</span></span><span className="mo-num">{fmtFull(x.amount)}</span></div>)}
    </div>
  </Sheet>;
}

function Spend({ m, all, plan, setPlan, go }: P & { all: MoneyFile }) {
  const [how, setHow] = useState(false);
  const rows = simulate(m, plan), y = yearSummary(m, plan), oneOff = oneOffPay(m);
  const months = m.forecast.months.slice(0, 12);
  const [name, setName] = useState(""), [amt, setAmt] = useState(""), [picked, setMon] = useState(0);   // -1 is the month in progress
  const mon = keepPick(picked, months.length);
  const cur = restOfMonth(m);
  const upd = (id: number, f: (x: PlanState["plans"][number]) => PlanState["plans"][number] | null) =>
    setPlan({ ...plan, plans: plan.plans.map((x) => (x.id === id ? f(x) : x)).filter((x): x is PlanState["plans"][number] => x != null) });
  const add = () => {
    const a = numIn(amt);
    if (!name.trim() || a == null || a <= 0) return;
    setPlan({ ...plan, plans: [...plan.plans, { id: plan.next_id, name: name.trim().slice(0, 60), amt: Math.round(a), m: Math.max(0, mon), ym: mon < 0 ? cur.month : m.forecast.months[mon]?.month, on: true }], next_id: plan.next_id + 1 });
    setName(""); setAmt("");
  };
  const lastM = Math.max(0, rows.length - 1);
  return <>
    <div className="card">
      <div className="meta">{y.left < 0 ? `${m.year.parts ? "All pay" : "Regular pay"} is short of your ${plan.target}% savings target in ${m.year.label} by` : `Room in ${m.year.label} after your ${plan.target}% savings target${m.year.parts ? "" : ", regular pay only"}`}</div>
      <button className={`mp-big mp-open${y.left < 0 ? " bad" : ""}`} onClick={() => setHow(true)}>{fmtK(Math.abs(y.left))} ›</button>
      <div className="meta">{m.year.parts ? `Saves ${fmtPct(y.rate_base)} of total pay; target ${plan.target}%.` : `Regular pay saves ${fmtPct(y.rate_base)}; target ${plan.target}%. Bonus and LTIP are not counted.`}</div>
      <Bar value={Math.max(0, y.planned)} max={Math.max(y.budget, y.planned, 1)} tone={y.left < 0 ? "bad" : ""} label={`Planned ${fmtK(y.planned)} of ${fmtK(y.budget)}`} />
      <div className="mo-split"><small>planned {fmtK(y.planned)}{y.projects > 0 && (y.items ? `, ${fmtK(y.projects)} of it project payments` : " in project payments")}</small><small>budget {fmtK(y.budget)}</small></div>
      {!m.year.parts && (cur.income - cur.lump > 0 || cur.spend > 0) && <div className="meta">Counts what is still due in {monthLabel(cur.month)}: about {fmtK(cur.income - cur.lump)} of regular pay in and {fmtK(cur.spend)} out, {cur.month.startsWith(m.year.label) ? "in the year and in cash" : "in cash"}.</div>}
      <div className="meta">{m.year.parts ? "All pay in the year it lands: salary, the March LTIP, the December 31 cash bonus, NCPT and AWT." : "Built on your regular pay, third paychecks included. Bonus and LTIP are forecasting, not planning."}{oneOff > 0 && <> {fmtK(oneOff)} after tax is due in {m.year.label}. <button className="lnk" onClick={() => go?.({ tab: "plan", sub: "out" })}>See it in Outlook</button></>}</div>
    </div>
    <div className="card">
      <div className="mp-line"><span>Savings target, of total compensation</span><span className="mp-ctl">
        <button aria-label="Lower savings target" onClick={() => setPlan({ ...plan, target: Math.max(0, plan.target - 5) })}>−</button>
        <b>{plan.target}%</b>
        <button aria-label="Raise savings target" onClick={() => setPlan({ ...plan, target: Math.min(90, plan.target + 5) })}>+</button></span></div>
      <div className="mp-line"><span>{m.year.label} saved of total compensation{m.year.parts ? "" : ", regular pay only"}</span><b>{fmtPct(y.rate_base)}</b></div>
      <div className="mp-line"><span>With your plans</span><b className={y.rate_plans < plan.target / 100 ? "bad" : "ok"}>{fmtPct(y.rate_plans)}</b></div>
      <div className="meta">{plan.use ? "Your Balance budgets are in use." : "Usual spending is in use. Set everyday budgets in Balance."}</div>
    </div>
    {how && <HowSheet m={all} shown={m} plan={plan} go={go} onClose={() => setHow(false)} />}
    <h2>Your plans</h2>
    <div className="card">
      {plan.plans.length === 0 && <div className="meta">No plans yet.</div>}
      {plan.plans.map((x) => {
        const at = itemIndex(m, x);   // -1: before the forecast starts (the month in progress, or already past), or beyond it
        const now = isThisMonth(m, x);
        const ok = at < 0 ? (!now || rows.every((r) => r.cash >= m.floor)) : rows.slice(at).every((r) => r.cash >= m.floor);
        const go = (i: number) => upd(x.id, (p) => ({ ...p!, m: Math.max(0, i), ym: i < 0 ? cur.month : m.forecast.months[i]?.month ?? p!.ym }));
        return <div className="mp-plan" key={x.id}>
          <button className="mp-chk" role="checkbox" aria-checked={x.on} aria-label={`Include ${x.name}`} onClick={() => upd(x.id, (p) => ({ ...p!, on: !p!.on }))}>{x.on ? "✓" : ""}</button>
          <div className="mp-mid"><b>{x.name} · {fmtK(x.amt)}</b>
            <div className={`meta${x.on && !ok ? " bad" : ""}`}>{!x.on ? "not counted" : at < 0 && !now ? "outside the forecast months" : ok ? "cash covers it" : "takes cash below your floor"}</div></div>
          <div className="mp-ctl">
            <button aria-label={`Move ${x.name} a month earlier`} disabled={at < 0 || (at === 0 && !cur.month)} onClick={() => go(at - 1)}>‹</button>
            <span className="mp-mon">{monthLabel(itemMonth(m, x))}</span>
            <button aria-label={`Move ${x.name} a month later`} disabled={(at < 0 && !now) || at >= lastM} onClick={() => go(at + 1)}>›</button>
            <button aria-label={`Remove ${x.name}`} onClick={() => upd(x.id, () => null)}>✕</button>
          </div>
        </div>;
      })}
      <div className="mp-add">
        <input className="ans" type="text" placeholder="What, e.g. kitchen" aria-label="Plan name" value={name} onChange={(e) => setName(e.target.value)} />
        <input className="ans" type="number" inputMode="numeric" placeholder="Amount" aria-label="Plan amount" value={amt} onChange={(e) => setAmt(e.target.value)} />
        <select className="ans" aria-label="Plan month" value={mon} onChange={(e) => setMon(Number(e.target.value))}>
          {cur.month && <option value={-1}>{monthLabel(cur.month)} (now)</option>}
          {months.map((r, i) => <option key={r.month} value={i}>{monthLabel(r.month)}</option>)}
        </select>
        <button className="primary" onClick={add} aria-label="Add plan">Add</button>
      </div>
    </div>
  </>;
}

function Balance({ m, plan, setPlan, go }: P) {
  const toCat = (name: string) => go?.({ tab: "spending", cat: name });
  const lines = scoredLines(m), n = lines.length;
  const r = balanceSolve(m, plan), b = budgetsInForce(m, plan, r), now = spentNow(m, plan);
  const needs = m.spend.needs_12m, saved = r.income - needs - sumOf(b), savedNow = r.income - needs - sumOf(now), diff = saved - savedNow;
  const [A, B] = plan.names;
  const rate = (key: string, p: 0 | 1) => plan.ratings[key]?.[p] ?? DEFAULT_RATING;
  const setRate = (key: string, p: 0 | 1) => {
    const cur: [number, number] = [rate(key, 0), rate(key, 1)];
    cur[p] = (cur[p] + 1) % 6;
    setPlan({ ...plan, ratings: { ...plan.ratings, [key]: cur } });
  };
  const setLater = (p: 0 | 1) => { const l: [number, number] = [...plan.later]; l[p] = (l[p] + 1) % 6; setPlan({ ...plan, later: l }); };
  const setMap = (field: "now" | "budgets", key: string, s: string) => {
    const v = numIn(s), next = { ...plan[field] };
    if (v == null) delete next[key]; else next[key] = Math.max(0, v);
    setPlan({ ...plan, [field]: next });
  };
  const gaps = lines.map((l, k) => [l.name, r.solo[1][k] - r.solo[0][k]] as [string, number])
    .concat([["Saved for later", r.solo[1][n] - r.solo[0][n]]])
    .filter((g) => Math.abs(g[1]) >= 500).sort((x, y) => Math.abs(y[1]) - Math.abs(x[1])).slice(0, 3);
  const reset = () => setPlan({ ...plan, ratings: {}, later: [DEFAULT_RATING, DEFAULT_RATING], now: {}, budgets: {}, min_save: 15, lens: true, use: false });
  return <>
    <div className="card">
      <div className="meta">Saved with these budgets</div>
      <div className="mp-big">{r.income > 0 ? fmtPct(saved / r.income) : "–"}</div>
      <div className="meta">{fmtK(saved)} a year, {Math.abs(diff) < 500 ? "about the same as now" : `${fmtK(Math.abs(diff))} ${diff > 0 ? "more" : "less"} than now`}. In the fair middle {A} gets {Math.round(r.share[0] * 100)}% and {B} {Math.round(r.share[1] * 100)}% of what each would choose alone.</div>
      {r.short && <p className="note bad">Income does not cover needs, minimums and the savings floor.</p>}
    </div>
    <h2>What each of you values (tap, 0 to 5)</h2>
    <div className="card">
      <div className="mp-rt mp-head"><span /><span>{A}</span><span>{B}</span></div>
      {lines.map((l) => <div className="mp-rt" key={l.key}><button className="lnk mp-nm" onClick={() => toCat(l.name)} aria-label={`${l.name}: open its spending`}>{l.name}</button>
        {([0, 1] as const).map((p) => <button key={p} aria-label={`${l.name}, ${plan.names[p]}: ${rate(l.key, p)} of 5, tap to change`} onClick={() => setRate(l.key, p)}>{rate(l.key, p)}</button>)}</div>)}
      <div className="mp-rt"><span><b>Security later</b></span>
        {([0, 1] as const).map((p) => <button key={p} aria-label={`Security later, ${plan.names[p]}: ${plan.later[p]} of 5, tap to change`} onClick={() => setLater(p)}>{plan.later[p]}</button>)}</div>
    </div>
    {gaps.length ? <><h2>Where you differ</h2><div className="card">{gaps.map(([nm, g]) => <div className="mp-line" key={nm}>{lines.some((l) => l.name === nm) ? <button className="lnk mp-nm" onClick={() => toCat(nm)} aria-label={`${nm}: open its spending`}>{nm}</button> : <span>{nm}</span>}<span>{g > 0 ? B : A} +{fmtK(Math.abs(g))}</span></div>)}</div></>
      : <p className="note">Your ratings match, so there is nothing to settle yet.</p>}
    <h2>Budgets per year (type over any)</h2>
    <div className="card">
      <div className="mp-bt mp-head"><span /><span>Spent now</span><span>Budget</span></div>
      {lines.map((l, k) => <div className="mp-bt" key={l.key}>
        <span><button className="lnk mp-nm" onClick={() => toCat(l.name)} aria-label={`${l.name}: open its spending`}>{l.name}</button><small className="meta"> {fmtK(b[k] / 12)} a month</small></span>
        <input className="ans" type="number" inputMode="numeric" aria-label={`${l.name} spent now per year`} placeholder={String(Math.round(l.n12))} value={plan.now[l.key] ?? ""} onChange={(e) => setMap("now", l.key, e.target.value)} />
        <input className="ans" type="number" inputMode="numeric" aria-label={`${l.name} budget per year`} placeholder={String(Math.round(r.mid[k] / 100) * 100)} value={plan.budgets[l.key] ?? ""} onChange={(e) => setMap("budgets", l.key, e.target.value)} />
      </div>)}
      <div className="mp-bt"><span>Never save less than, % of total pay</span><span />
        <input className="ans" type="number" inputMode="numeric" aria-label="Minimum savings rate, percent" value={plan.min_save} onChange={(e) => setPlan({ ...plan, min_save: Math.max(0, Math.min(90, numIn(e.target.value) ?? 0)) })} /></div>
    </div>
    <p className="note">A grey budget is the fair middle. A number you type replaces it.</p>
    <div className="card">
      <button className="mp-switch" role="switch" aria-checked={plan.lens} onClick={() => setPlan({ ...plan, lens: !plan.lens })}>
        <span className="mp-chk">{plan.lens ? "✓" : ""}</span><span><b>Long-term habit lens</b><br /><small className="meta">Health and memories count a bit more, habits a bit less</small></span></button>
      <button className="mp-switch" role="switch" aria-checked={plan.use} onClick={() => setPlan({ ...plan, use: !plan.use })}>
        <span className="mp-chk">{plan.use ? "✓" : ""}</span><span><b>Use these budgets in my plan</b><br /><small className="meta">Spend, Overview and Outlook follow them</small></span></button>
    </div>
    <button className="wide" onClick={reset} aria-label="Reset balance to starting values">Back to starting values</button>
    <p className="note">Ratings are a starting point, not advice.</p>
  </>;
}

function TaxTrackerView({ m, send, can }: { m: MoneyFile; send?: Sender; can?: boolean }) {
  const t = m.tax.tracker;
  const [who, setWho] = useState<"wade" | "julie">("wade"), [stubDate, setStubDate] = useState(() => localDay());
  const [fedYtd, setFedYtd] = useState(""), [caYtd, setCaYtd] = useState(""), [fedPeriod, setFedPeriod] = useState(""), [caPeriod, setCaPeriod] = useState("");
  const [payDate, setPayDate] = useState(() => localDay()), [taxYear, setTaxYear] = useState(String(t?.year ?? new Date().getFullYear()));
  const [jurisdiction, setJurisdiction] = useState<"fed" | "ca">("fed"), [amount, setAmount] = useState(""), [message, setMessage] = useState("");
  const submit = async (payload: Parameters<Sender>[0], done: () => void) => {
    if (!send) return;
    const err = await send(payload);
    setMessage(err || "Saved. The new figures will appear after the desk refreshes.");
    if (!err) done();
  };
  if (!t) return null;
  const side = (key: "fed" | "ca", label: string) => {
    const x = t[key], short = x.cushion < 0;
    return <section key={key}>
      <h3>{label}</h3>
      <div className="card">
        <div className="mp-line"><span>Tax</span><b>{fmtFull(x.tax)}</b></div>
        <div className="mp-line"><span>Needed for safe harbor</span><b>{fmtFull(x.needed)}</b></div>
        <div className="mp-line"><span>Covered</span><b>{fmtFull(x.covered)}</b></div>
        <div className="mp-line"><span>{short ? "Short by" : "Cushion"}</span><b style={short ? { color: "var(--bad)" } : undefined}>{fmtFull(Math.abs(x.cushion))}</b></div>
        <p className="meta">{x.basis}</p>
      </div>
      <div className="card">
        <div className="tax-qhead"><span>Due</span><span>Need</span><span>Paid</span><span>State</span></div>
        {x.installments.map((q) => <div className="tax-qrow" key={q.due}><span>{shortDate(q.due)}</span><span>{fmtK(q.required)}</span><span>{fmtK(q.paid)}</span><span>{q.status === "short" ? `Short ${fmtK(q.short)}` : q.status}</span></div>)}
      </div>
      {short && <div className="card">
        <b>What to do</b>
        {key === "fed" && <p className="meta">Julie’s NCPT payroll has {fmtFull(t.actions.ncpt_fed_room)} of federal room under its {fmtFull(t.actions.ncpt_cap)} cap. Going over the cap needs Wade’s yes. California withholding has no such cap.</p>}
        {key === "ca" && <p className="meta">California withholding has no cap. Add {fmtFull(Math.abs(x.cushion))} through payroll if you can.</p>}
        {t.actions.bonus_available && <p className="meta">Extra withholding on Wade’s December bonus can cover {fmtFull(Math.abs(x.cushion))}.</p>}
        <p className="meta">A January 15 estimated payment of {fmtFull(Math.abs(x.cushion))} covers the last installment only. Extra withholding is what can fix earlier quarters.</p>
      </div>}
    </section>;
  };
  return <>
    <h2>Estimated tax and withholding, {t.year}</h2>
    {side("fed", "Federal")}{side("ca", "California")}
    {bonusCaveat(t) && <p className="note">{bonusCaveat(t)}</p>}
    {t.actions.no_payment_needed && <div className="card"><b>No estimated payment needed to avoid a penalty</b><p className="meta">{t.actions.april_balance_due > 0 ? `Expected balance due with the return in April: ${fmtFull(t.actions.april_balance_due)}.` : `Expected refund with the return in April: about ${fmtFull(t.actions.april_refund ?? 0)}.`}</p></div>}
    <h3>Where withholding comes from</h3>
    <div className="card">{(["wade", "julie"] as const).map((person) => {
      const s = t.actions.stubs[person], source = s?.source === "stub" ? `Pay stub dated ${s.as_of}${s.period_estimated ? "; remaining pay per check estimated" : ""}` : `Estimated from the desk’s withholding calibration (${t.sources[person]?.basis ?? "calibrated pay"})`;
      return <div key={person} className="mp-line"><span>{person === "wade" ? "Wade" : "Julie"}<small className="meta">{source}</small></span><b>Fed {fmtK(s?.fed ?? t.sources[person]?.fed ?? 0)} · CA {fmtK(s?.ca ?? t.sources[person]?.ca ?? 0)}</b></div>;
    })}</div>
    {t.awt && <><h3>AWT rental</h3><div className="card">
      <div className="mp-line"><span>Taxable net</span><b>{fmtFull(t.awt.taxable_net)}</b></div>
      <div className="mp-line"><span>Added income tax, federal and CA</span><b>{fmtFull(t.awt.fed_added)} · {fmtFull(t.awt.ca_added)}</b></div>
      <div className="mp-line"><span>LLC California tax</span><b>{fmtFull(t.awt.llc_tax)}</b></div>
      <div className="mp-line"><span>Next due</span><b>{shortDate(t.awt.llc_next_due)}</b></div>
    </div></>}
    <h3>Entries</h3>
    <div className="card">{t.actions.entries.length ? t.actions.entries.map((entry) => <div className="mp-line" key={entry.id}>
      <span>{entry.who ? `${entry.who === "wade" ? "Wade" : "Julie"} stub · ${entry.as_of}` : `${entry.jurisdiction === "fed" ? "Federal" : "California"} payment · ${entry.date} · ${fmtFull(entry.amount ?? 0)}`}</span>
      <button className="lnk" disabled={!can || !send} onClick={() => void submit(moneyTaxRemove(entry.id), () => {})}>Remove</button>
    </div>) : <p className="meta">No stubs or manual payments yet.</p>}</div>
    <h3>Add a pay stub</h3>
    <form className="card tax-form" onSubmit={(e) => { e.preventDefault(); void submit(moneyTaxStub({ who, as_of: stubDate, fed_ytd: Number(fedYtd), ca_ytd: Number(caYtd), ...(fedPeriod !== "" ? { fed_period: Number(fedPeriod) } : {}), ...(caPeriod !== "" ? { ca_period: Number(caPeriod) } : {}) }), () => { setFedYtd(""); setCaYtd(""); setFedPeriod(""); setCaPeriod(""); }); }}>
      <label>Who<select value={who} onChange={(e) => setWho(e.target.value as "wade" | "julie")}><option value="wade">Wade</option><option value="julie">Julie</option></select></label>
      <label>Stub date<input type="date" required value={stubDate} onChange={(e) => setStubDate(e.target.value)} /></label>
      <label>Federal year to date<input type="number" min="0" step="0.01" required inputMode="decimal" value={fedYtd} onChange={(e) => setFedYtd(e.target.value)} /></label>
      <label>CA year to date<input type="number" min="0" step="0.01" required inputMode="decimal" value={caYtd} onChange={(e) => setCaYtd(e.target.value)} /></label>
      <label>This paycheck, federal<input type="number" min="0" step="0.01" inputMode="decimal" value={fedPeriod} onChange={(e) => setFedPeriod(e.target.value)} /></label>
      <label>This paycheck, CA<input type="number" min="0" step="0.01" inputMode="decimal" value={caPeriod} onChange={(e) => setCaPeriod(e.target.value)} /></label>
      <button className="wide" disabled={!can || !fedYtd || !caYtd}>Add a pay stub</button>
    </form>
    <h3>Add an estimated payment</h3>
    <form className="card tax-form" onSubmit={(e) => { e.preventDefault(); void submit(moneyTaxPayment({ date: payDate, jurisdiction, tax_year: Number(taxYear), amount: Number(amount) }), () => setAmount("")); }}>
      <label>Date<input type="date" required value={payDate} onChange={(e) => setPayDate(e.target.value)} /></label>
      <label>Tax year<input type="number" min="2000" max="2100" required value={taxYear} onChange={(e) => setTaxYear(e.target.value)} /></label>
      <label>Federal or CA<select value={jurisdiction} onChange={(e) => setJurisdiction(e.target.value as "fed" | "ca")}><option value="fed">Federal</option><option value="ca">California</option></select></label>
      <label>Amount<input type="number" min="0.01" step="0.01" required inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
      <button className="wide" disabled={!can}>Add an estimated payment</button>
    </form>
    {message && <p className="note" role="status">{message}</p>}
  </>;
}

function Tax({ m, plan, setPlan, go, send, can }: P) {
  const t = taxRoom(m), d = deferral(m, plan.deferral_pct);
  const [room, setRoom] = useState<(typeof t.rows)[number] | null>(null);
  return <>
    {m.tax.priorities && <MoneyDeferrals list={m.tax.priorities} m={m} plan={plan} />}
    {m.tax.priorities && <h2>The year in detail<small>{m.year.label}</small></h2>}
    <div className="card">
      <div className="mp-line"><span>Unused room, {m.year.label}</span><b>{fmtK(t.unused)}</b></div>
      <div className="mp-line"><span>401(k) match, invested in January</span><b>{fmtK(m.income.match_january)}</b></div>
      <div className="mp-line"><span>Estimated tax this year</span><b>{fmtK(m.tax.estimated_year)}</b></div>
      {(() => {
        const nx = m.bills.filter((b) => b.kind === "tax").sort((a, b) => a.date.localeCompare(b.date))[0];
        return nx ? <div className="mp-line"><span>Next quarterly estimate, {shortDate(nx.date)}</span><b>{fmtK(nx.amount)}</b></div> : null;
      })()}
    </div>
    {m.tax.tracker && <TaxTrackerView m={m} send={send} can={can} />}
    {!m.tax.tracker && m.tax.year_end && (() => {
      const y = m.tax.year_end, short = y.cushion < 0;
      return <>
        <h2>Year-end check, {y.year}</h2>
        <div className="card">
          <div className="mp-line"><span>Income tax for the year</span><b>{fmtK(y.income_tax)}</b></div>
          <div className="mp-line"><span>Covered so far, paychecks and payments</span><b>{fmtK(y.covered)}</b></div>
          <div className="mp-line"><span>Needed to avoid a penalty (90%)</span><b>{fmtK(y.ninety_pct)}</b></div>
          <div className="mp-line"><span>{short ? "Short by" : "Cushion"}</span><b style={short ? { color: "var(--bad)" } : undefined}>{fmtK(Math.abs(y.cushion))}</b></div>
          <div className="mp-line"><span>Balance due with the return in April, about</span><b>{fmtK(y.owe_by_april)}</b></div>
          <div className="meta">{short ? "Add the shortfall to withholding on the last December paychecks: withholding counts as paid evenly all year. " : "No estimated payment is needed to avoid a penalty if this holds. "}{y.basis} Replace it with the year to date on the last pay stubs before acting.</div>
        </div>
      </>;
    })()}
    <MoneyTaxLevers m={m} plan={plan} setPlan={setPlan} />
    <h2>By account</h2>
    <div className="card flush">{t.rows.map((r) => <button className="mo-step tap" key={r.id} onClick={() => setRoom(r)} aria-label={`${r.label}: ${fmtK(r.planned)} of ${fmtK(r.limit)}. Open`}>
      <div className="mo-split"><span>{r.label}</span><span>{fmtK(r.planned)} <small>/ {fmtK(r.limit)}</small></span></div>
      <Bar value={r.planned} max={r.limit} label={`${r.label}: ${fmtK(r.planned)} of ${fmtK(r.limit)}`} />
      <div className="meta">{r.note}{r.open > 0 ? ` · ${fmtK(r.open)} open` : ""}</div>
    </button>)}{t.rows.length === 0 && <div className="meta">No contribution limits in the file.</div>}</div>
    <h2>Deferred comp on a {fmtK(d.bonus)} bonus{d.month ? ` (${monthLabel(d.month)})` : ""}</h2>
    <Seg label="Deferral share" value={plan.deferral_pct} opts={[[0, "None"], [10, "10%"], [25, "25%"], [50, "50%"]]} set={(v) => setPlan({ ...plan, deferral_pct: v })} />
    <div className="card">
      <div className="mp-line"><span>Pay deferred</span><b>{fmtK(d.deferred)}</b></div>
      <div className="mp-line"><span>Tax postponed, about</span><b>{fmtK(d.taxPostponed)}</b></div>
      <div className="mp-line"><span>Less cash that year, about</span><b>{fmtK(d.cashLower)}</b></div>
    </div>
    <p className="note">A what-if only: it does not change the forecast. Elections close ahead of the pay.</p>
    {room && <Sheet title={room.label} onClose={() => setRoom(null)}>
      <div className="card flush">
        <div className="mo-row"><span className="t">Put in so far this year</span><span className="mo-num">{fmtFull(room.planned)}</span></div>
        <div className="mo-row"><span className="t">Limit for the year</span><span className="mo-num">{fmtFull(room.limit)}</span></div>
        <div className="mo-row"><span className="t">Room still open</span><b className="mo-num">{fmtFull(room.open)}</b></div>
      </div>
      {room.note && <p className="note">{room.note}</p>}
      <p className="note">Contributions the desk has seen in the ledger count as put in. Money for a year can often still go in until the tax deadline, so check the account's own rules before relying on the open room.</p>
      <div className="row"><button onClick={() => { setRoom(null); go?.({ tab: "assets", view: "inv" }); }}>Open Assets ›</button><button onClick={() => { setRoom(null); go?.({ tab: "assets", view: "bs" }); }}>Balance sheet ›</button></div>
    </Sheet>}
  </>;
}

function Mix({ m, plan, setPlan }: P) {
  const cls = m.allocation.classes, groups = allocGroups(m), tot = sumOf(cls.map((c) => c.value)), fl = allocationFlags(m, plan);
  const setT = (name: string, s: string) => {
    const v = numIn(s), next = { ...plan.mix_targets };
    if (v == null) delete next[name]; else next[name] = Math.max(0, Math.min(100, v));
    setPlan({ ...plan, mix_targets: next });
  };
  const row = (c: { name: string; value: number }) => {
      const a = tot > 0 ? (c.value / tot) * 100 : 0, t = plan.mix_targets[c.name];
      const off = t != null && Math.abs(a - t) >= assume(m, plan).drift;
      return <div className="mo-step" key={c.name}>
        <div className="mo-split"><span>{c.name}</span><span>{a.toFixed(0)}% · {fmtK(c.value)}</span></div>
        <Bar value={a} max={100} tone={off ? "warn" : ""} ticks={t != null ? [t] : []} label={`${c.name}: ${a.toFixed(0)}%${t != null ? `, target ${t}%` : ""}`} />
        <label className="mp-tgt">Target %<input className="ans" type="number" inputMode="numeric" aria-label={`${c.name} target percent`} value={t ?? ""} placeholder="none" onChange={(e) => setT(c.name, e.target.value)} /></label>
      </div>;
  };
  return <>
    <h2>Off base ({fl.length} to check)</h2>
    <div className="card">{fl.length ? fl.map((f) => <div className="mo-step" key={f.id}>{f.text}</div>) : <div className="meta">Nothing off base.</div>}</div>
    {groups.length > 0 && <>
      <h2>By type<small>set a target here</small></h2>
      <div className="card">{groups.map(row)}</div>
    </>}
    <h2>By class<small>detail</small></h2>
    <div className="card">{cls.slice(0, 8).map(row)}</div>
    {cls.length > 8 && <details className="more"><summary>More classes ({cls.length - 8})</summary>
      <div className="card">{cls.slice(8).map(row)}</div>
    </details>}
    <p className="note">Flags: {assume(m, plan).drift} points off target, or {assume(m, plan).cash}% or more of an account in cash (change them in the Money app’s Settings). The mark is the target.</p>
  </>;
}

export function CashChart({ rows, floor, ceiling, low: band, without, maybe }: { rows: { cash: number; month: string }[]; floor: number; ceiling: number; low?: number[]; without?: number[]; maybe?: number[] }) {
  if (!rows.length) return null;
  const vals = rows.map((r) => r.cash).concat(floor, ceiling, 0, band ?? [], without ?? [], maybe ?? []);
  const hi = Math.max(...vals), lo = Math.min(...vals), span = hi - lo || 1;
  const W = 300, H = 120, y = (v: number) => H - 6 - ((v - lo) / span) * (H - 12), x = (i: number) => (rows.length > 1 ? (i * W) / (rows.length - 1) : 0);
  const low = rows.reduce((b, r, i) => (r.cash < rows[b].cash ? i : b), 0);
  return <svg className="mp-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Cash runway: lowest ${fmtK(rows[low].cash)} in ${monthLabel(rows[low].month)}, floor ${fmtK(floor)}, ceiling ${fmtK(ceiling)}`}>
    <line className="floor" x1="0" x2={W} y1={y(floor)} y2={y(floor)} />
    <line className="ceil" x1="0" x2={W} y1={y(ceiling)} y2={y(ceiling)} />
    {band && band.length === rows.length && <polygon className="band" points={rows.map((r, i) => `${x(i)},${y(r.cash)}`).concat(rows.map((_, i) => `${x(rows.length - 1 - i)},${y(band[rows.length - 1 - i])}`)).join(" ")} />}
    {without && <polyline className="without" points={without.map((v, i) => `${x(i)},${y(v)}`).join(" ")} />}
    {maybe && <polyline className="maybe" points={maybe.map((v, i) => `${x(i)},${y(v)}`).join(" ")} />}
    <polyline className="cash" points={rows.map((r, i) => `${x(i)},${y(r.cash)}`).join(" ")} />
    <circle className="low" cx={x(low)} cy={y(rows[low].cash)} r="4" />
  </svg>;
}

function Outlook({ m, plan, go, send, can, openNetWorth }: P & { openNetWorth: () => void }) {
  const [hz, setHz] = useState<12 | 24>(12);
  const [walk, setWalk] = useState<number | null>(null);
  const [cas, setCas] = useState<Case>("likely");
  const rows = simulate(m, plan, activePlans(m).map((p) => atCase(p, cas))), shown = rows.slice(0, hz), cur = restOfMonth(m);
  const split = lumpSplit(m);
  const bare = activePlans(m).length ? simulate(m, plan, []).slice(0, hz).map((r) => r.cash) : undefined;
  const maybe = shown.some((r) => r.money_in > 0) ? shown.map((r) => r.cash + r.money_in) : undefined;
  const below = shown.filter((r) => r.cash < m.floor).length;
  const band = cashBand(m, shown.map((r) => r.cash));
  return <>
    <Seg label="Horizon" value={hz} opts={[[12, "12 months"], [24, "24 months"]]} set={setHz} />
    <h2>Cash runway with plans and projects</h2>
    {activePlans(m).length > 0 && <Seg label="Project estimates" value={cas} opts={[["low", "Low costs"], ["likely", "Likely"], ["high", "High costs"]]} set={setCas} />}
    <div className="card">
      <CashChart rows={shown} floor={m.floor} ceiling={m.ceiling} low={band?.low} without={bare} maybe={maybe} />
      {(bare || maybe) && <div className="meta mp-key"><span><i />With projects</span>{bare && <span><i className="without" />Without</span>}{maybe && <span><i className="maybe" />If expected money comes in</span>}</div>}
      {band && (() => { const i = band.low.reduce((b, v, j) => (v < band.low[b] ? j : b), 0); const under = band.low[i] < m.floor; return <div className="meta">The shaded band is a rough 1-in-10 bad stretch, from how much your monthly savings have moved: cash could fall to about {fmtK(band.low[i])} by {monthLabel(shown[i].month)}{under ? `, under your ${fmtK(m.floor)} floor` : ", still above your floor"}.</div>; })()}
      <div className="meta">{below ? <span className="chip bad">{below} months below your {fmtK(m.floor)} floor</span> : <span className="chip ok">No months below floor</span>}
        {" "}Free to spend without dipping under the floor now: {fmtK(rows[0]?.free ?? 0)}</div>
    </div>
    <MoneyProjects m={m} plan={plan} months={hz} cas={cas} send={send} can={can} />
    {(cur.lump > 0 || m.income.arrivals.length > 0) && <>
      <h2>Bonus and LTIP<small>after tax</small></h2>
      <div className="card flush">
        {cur.lump > 0 && <div className="mo-row"><span><span className="t">{monthLabel(cur.month)} month-end pay</span><span className="meta"> · still to land</span></span><span className="mo-num">{fmtK(cur.lump)}</span></div>}
        {m.income.arrivals.map((a) => <div className="mo-row" key={`${a.kind}-${a.month}`}><span><span className="t">{a.kind}</span><span className="meta"> · {monthLabel(a.month)} · {fmtK(a.gross)} before tax</span></span><span className="mo-num">{fmtK(a.net)}</span></div>)}
        {split && <>
          <div className="mo-row"><span className="t">Where this month's bonus goes</span></div>
          <div className="mo-row"><span className="t">401(k)<span className="meta"> taken from the pay first, up to the year's limit; the amounts below are after it</span></span></div>
          <div className="mo-row"><span className="t">Checking, up to your {fmtK(m.ceiling)} ceiling</span><span className="mo-num">{fmtK(split.toChecking)}</span></div>
          <div className="mo-row"><span className="t">Brokerage, the rest</span><span className="mo-num">{fmtK(split.toBrokerage)}</span></div>
        </>}
        {m.income.match_january > 0 && <div className="mo-row"><span className="t">January employer match goes straight into the 401(k)</span></div>}
      </div>
      <p className="note">{m.year.parts ? "These are in the cash runway above, and the Spend planner counts them in the year they land." : "These are in the cash runway above, and left out of the Spend planner, which runs on regular pay."}</p>
    </>}
    {(m.pay_growth?.years.length ?? 0) > 0 && <>
      <h2>Pay by year<small>salary, bonus and LTIP before tax</small></h2>
      <div className="card flush mp-pay-growth">
        <div className="mp-pay-head"><span>Year</span><span>Salary</span><span>Bonus</span><span>LTIP</span><span>Total · change</span></div>
        {m.pay_growth!.years.map((r) => <div className="mp-pay-row" key={r.year}>
          <span>{r.year}<small>{r.year < Number(m.year.label) ? "Paid" : r.year === Number(m.year.label) ? "This year" : "Expected"}{r.change == null ? "" : ` · ${r.change >= 0 ? "+" : ""}${r.change.toFixed(1)}%`}</small></span>
          <span>{fmtK(r.salary)}</span><span>{fmtK(r.bonus)}</span><span>{fmtK(r.ltip)}</span><b>{fmtK(r.total)}</b>
        </div>)}
      </div>
      <p className="note">From the official pay grid on the desk. Change is against the prior year.</p>
    </>}
    <h2>Month by month<small>cash at month end, with your plans</small></h2>
    <div className="card">
      {rows.slice(0, 12).map((r, i) => {
        const cash = surplus(m, r.cash), invested = cash.brokerage;
        const chips: [string, string][] = [];
        for (const a of m.income.arrivals) if (a.month === r.month) chips.push(["ok", a.kind]);
        if (r.month.endsWith("-01") && m.income.match_january > 0) chips.push(["", "401(k) match"]);
        for (const x of plan.plans) if (x.on && itemMonth(m, x) === r.month) chips.push(["warn", x.name]);
        for (const p of activePlans(m)) if (p.lines.some((l) => !l.in && l.remaining > 0 && lineIndex(m, l) === rows.indexOf(r))) chips.push(["warn", p.name]);
        return <button className="mp-cal tap" key={r.month} onClick={() => setWalk(i)} aria-label={`${monthLabel(r.month)}: checking ${fmtK(cash.checking)} at month end. Open`}>
          <span className="mp-mon">{monthLabel(r.month)}</span>
          <span className="mp-mid">{chips.length ? chips.map(([c, t], j) => <span key={j} className={`chip ${c}`}>{t}</span>) : <span className="meta">usual month</span>}</span>
          <b className={cash.checking < m.floor ? "bad" : ""}>{fmtK(cash.checking)}{invested > 0 && <small className="meta"> +{fmtK(invested)} invested</small>}</b>
        </button>;
      })}
    </div>
    {rows.findIndex((r) => r.cash > m.ceiling) >= 0 && <p className="note">Cash passes your {fmtK(m.ceiling)} ceiling in {monthLabel(rows[rows.findIndex((r) => r.cash > m.ceiling)].month)}. Money above the ceiling goes to the brokerage; the chart above the ceiling line is that invested money plus your cash.</p>}
    <button className="btn" onClick={openNetWorth}>Open Net worth view ›</button>
    {walk != null && rows[walk] && (() => {
      const r = rows[walk], base = m.forecast.months[walk], rawPrev = walk > 0 ? rows[walk - 1].cash : m.cash_now, invested = surplus(m, r.cash).brokerage - surplus(m, rawPrev).brokerage, plansTo = (base?.cash ?? r.cash) - r.cash;
      const start = walk > 0 ? surplus(m, rawPrev).checking : m.cash_now, end = surplus(m, r.cash).checking, moved = walk > 0 ? invested : surplus(m, r.cash).brokerage;
      const arr = m.income.arrivals.filter((a) => a.month === r.month), mine = plan.plans.filter((x) => x.on && itemMonth(m, x) === r.month);
      return <Sheet title={monthLabel(r.month)} onClose={() => setWalk(null)}>
        <div className="card flush">
          <div className="mo-row"><span className="t">{walk > 0 ? `Cash at the end of ${monthLabel(rows[walk - 1].month)}` : "Cash today"}</span><span className="mo-num">{fmtFull(start)}</span></div>
          {walk === 0 && m.current && <div className="mo-row"><span className="t">Rest of {monthLabel(m.current.month)}<span className="meta"> pay still due{m.current.lump_net ? ", the year-end bonus included," : ""} less spending</span></span><span className="mo-num">{fmtFull(m.current.income_net - m.current.spend)}</span></div>}
          <div className="mo-row"><span className="t">{walk === 0 ? `${monthLabel(r.month)} itself` : "Change in the month"}<span className="meta"> pay and spending as forecast, less plans and projects</span></span><span className="mo-num">{fmtFull(r.cash - rawPrev - (walk === 0 && m.current ? m.current.income_net - m.current.spend : 0))}</span></div>
          {Math.abs(moved) > 0.5 && <div className="mo-row"><span className="t">{moved < 0 ? "Drawn back from the brokerage" : "Moved to the brokerage"}</span><span className="mo-num">{fmtFull(-moved)}</span></div>}
          <div className="mo-row"><span className="t">Cash at the end of {monthLabel(r.month)}</span><b className={`mo-num ${r.cash < m.floor ? "down" : ""}`}>{fmtFull(end)}</b></div>
          {plansTo > 1 && <div className="mo-row"><span className="t">Plans, projects and budgets, taken off so far<span className="meta"> without them, cash and investing together would be {fmtFull(base?.cash ?? r.cash)}</span></span><span className="mo-num">{fmtFull(plansTo)}</span></div>}
          <div className="mo-row"><span className="t">Free to spend without dipping under the floor</span><span className="mo-num">{fmtFull(r.free)}</span></div>
          {band && <div className="mo-row"><span className="t">Low end of a bad stretch<span className="meta"> 1 in 10</span></span><span className="mo-num">{fmtFull(Math.min(band.low[walk] ?? r.cash, m.ceiling))}</span></div>}
        </div>
        {(arr.length > 0 || mine.length > 0 || (r.month.endsWith("-01") && m.income.match_january > 0)) && <><h2>In this month</h2>
          <div className="card flush">
            {arr.map((a) => <div className="mo-row" key={a.kind}><span className="t">{a.kind}<span className="meta"> {fmtFull(a.gross)} before tax</span></span><span className="mo-num">{fmtFull(a.net)}</span></div>)}
            {r.month.endsWith("-01") && m.income.match_january > 0 && <div className="mo-row"><span className="t">401(k) match invested<span className="meta"> not cash</span></span><span className="mo-num">{fmtFull(m.income.match_january)}</span></div>}
            {mine.map((x) => <div className="mo-row" key={x.id}><span className="t">{x.name}<span className="meta"> your plan</span></span><span className="mo-num">{fmtFull(x.amt)}</span></div>)}
          </div></>}
        <div className="row"><button onClick={() => { setWalk(null); go?.({ tab: "spending", flow: "flow" }); }}>Income and outflows behind it ›</button></div>
      </Sheet>;
    })()}
    <p className="note">The forecast is built on the desk; your plans and budgets are taken off its cash and net worth here. An estimate.{go && m.balance_sheet.lines ? <> <button className="lnk" onClick={() => go({ tab: "assets", view: "proj" })}>Every account and the 10-year forecast ›</button></> : null}</p>
  </>;
}

export default function MoneyPlan(props: P & { initial?: View }) {
  const [view, setView] = useState<View>(props.initial ?? "spend");
  const [year, setYear] = useState(() => defaultPlanYear(props.m));
  const planned = planFor(props.m, year);
  return <div className="mp">
    <Seg label="Plan views" value={view} opts={VIEWS} set={setView} />
    {props.m.next_year && (view === "spend" || view === "bal") && <Seg label="Plan year" value={year} opts={[["this", props.m.year.label], ["next", props.m.next_year.label]]} set={setYear} />}
    {view === "spend" && <Spend {...props} m={planned} all={props.m} />}
    {view === "bal" && <Balance {...props} m={planned} />}
    {view === "tax" && <Tax {...props} />}
    {view === "mix" && <Mix {...props} />}
    {view === "out" && <Outlook {...props} openNetWorth={() => setView("nw")} />}
    {view === "nw" && <NetWorth m={props.m} plan={props.plan} go={props.go} send={props.send} can={props.can ?? false} />}
  </div>;
}
