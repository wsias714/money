/* Plan: Outlook (MoneyOutlook.tsx), To do (dated tax jobs, the tax detail and papers), Projects and Budgets. All maths is in lib/moneyEngine.ts; this file only draws and
   edits the plan state (held by the Money shell until sent). Net worth and the mix are under Assets. */
import { useEffect, useState } from "react";
import "./MoneyPlan.css";
import type { MoneyFile, PlanState } from "./lib/moneyTypes.ts";
import {
  balanceSolve, budgetsInForce, oneOffPay, deferral, planFor, defaultPlanYear, projectsInYear, fmtK, fmtPct, monthLabel, restOfMonth, scoredLines, spentNow, taxRoom, yearSummary, DEFAULT_RATING,
} from "./lib/moneyEngine.ts";
import { Bar } from "./MoneyOverview.tsx";
import BudgetSlider, { type Mark } from "./BudgetSlider.tsx";
import { Sheet } from "./Chrome.tsx";
import MoneyTaxLevers from "./MoneyTaxLevers.tsx";
import MoneyDeferrals from "./MoneyDeferrals.tsx";
import { WhereItGoesCard } from "./WhereItGoes.tsx";
import Outlook from "./MoneyOutlook.tsx";
import MoneyIncome from "./MoneyIncome.tsx";
import { Fold, Why } from "./Fold.tsx";
import { NO_WHATIF } from "./lib/whatIf.ts";
import { planView, type PlanView } from "./lib/goTo.ts";
import { savingsWindow } from "./lib/homeView.ts";
import type { Sender } from "./Answer.tsx";
import MoneyProjectsTab from "./MoneyProjectsTab.tsx";
import { MoneyTaxDocs, type DocSender } from "./MoneyTaxDocs.tsx";
import type { Money } from "./lib/snapshot.ts";
import { fmtFull, localDay, monthYear, shortDate } from "./lib/moneyFormat.ts";
import { bonusCaveat, taxStatus } from "./lib/taxCaveat.ts";
import { moneyTaxPayment, moneyTaxRemove, moneyTaxStub } from "./lib/inbox.ts";

const VIEWS: [PlanView, string][] = [["out", "Outlook"], ["tax", "To do"], ["proj", "Projects"], ["bal", "Budgets"], ["inc", "Income"]];
import type { Go } from "./Chrome.tsx";
type P = { m: MoneyFile; plan: PlanState; setPlan: (p: PlanState) => void; go?: (g: Go) => void; send?: Sender; can?: boolean; canTick?: boolean };   // canTick: this desk takes the Sent tick on a tax to-do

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
    {whole && <Why>Each amount counts in the year it is paid. Taxes are the desk's estimate for the year. {shown.year.label} NCPT pay is {source === "plan" ? "the practice's own plan" : source === "carried" ? `the practice's ${shown.year.parts?.ncpt_plan_from ?? "last"} plan, repeated unchanged until it publishes one for ${shown.year.label}` : "a placeholder forecast: NCPT has not published a plan for it"}.</Why>}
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
  const y = yearSummary(m, plan), oneOff = oneOffPay(m), cur = restOfMonth(m), now = savingsWindow(all.savings_review?.monthly ?? []);
  return <>
    <div className="card">
      <div className="meta">{y.left < 0 ? `${m.year.parts ? "All pay" : "Regular pay"} is short of your ${plan.target}% savings target in ${m.year.label} by` : `Room in ${m.year.label} after your ${plan.target}% savings target${m.year.parts ? "" : ", regular pay only"}`}</div>
      <button className={`mp-big mp-open${y.left < 0 ? " bad" : ""}`} onClick={() => setHow(true)}>{fmtK(Math.abs(y.left))} ›</button>
      {now && <div className="meta">Saving {Math.round(now.rate3 * 100)}% of total pay now (last 3 months); target {plan.target}%.{!m.year.parts && " This forecast leaves out bonus and LTIP."}</div>}
      <Bar value={Math.max(0, y.planned)} max={Math.max(y.budget, y.planned, 1)} tone={y.left < 0 ? "bad" : ""} label={`Planned ${fmtK(y.planned)} of ${fmtK(y.budget)}`} />
      <div className="mo-split"><small>planned {fmtK(y.planned)}{y.projects > 0 && (y.items ? `, ${fmtK(y.projects)} of it project payments` : " in project payments")}</small><small>budget {fmtK(y.budget)}</small></div>
      {!m.year.parts && (cur.income - cur.lump > 0 || cur.spend > 0) && <div className="meta">Counts what is still due in {monthLabel(cur.month)}: about {fmtK(cur.income - cur.lump)} of regular pay in and {fmtK(cur.spend)} out, {cur.month.startsWith(m.year.label) ? "in the year and in cash" : "in cash"}.</div>}
      <Why>{m.year.parts ? "All pay in the year it lands: salary, the March LTIP, the December 31 cash bonus, NCPT and AWT." : "Built on your regular pay, third paychecks included. Bonus and LTIP are forecasting, not planning."}{oneOff > 0 && <> {fmtK(oneOff)} after tax is due in {m.year.label}. <button className="lnk" onClick={() => go?.({ tab: "plan", sub: "out" })}>See it in Outlook</button></>}</Why>
    </div>
    <div className="card">
      <div className="mp-line"><span>Savings target, of total compensation</span><span className="mp-ctl">
        <button aria-label="Lower savings target" onClick={() => setPlan({ ...plan, target: Math.max(0, plan.target - 5) })}>−</button>
        <b>{plan.target}%</b>
        <button aria-label="Raise savings target" onClick={() => setPlan({ ...plan, target: Math.min(90, plan.target + 5) })}>+</button></span></div>
      <Fold title="Other ways to count it" sub={`${m.year.label} as forecast`}>
        <div className="mp-line"><span>{m.year.label} saved of total compensation{m.year.parts ? "" : ", regular pay only"}</span><b>{fmtPct(y.rate_base)}</b></div>
        <div className="mp-line"><span>With your plans</span><b className={y.rate_plans < plan.target / 100 ? "bad" : "ok"}>{fmtPct(y.rate_plans)}</b></div>
      </Fold>
      <div className="meta">{plan.use ? "Your budgets are in use." : "Usual spending is in use. Set everyday budgets below."}</div>
    </div>
    {how && <HowSheet m={all} shown={m} plan={plan} go={go} onClose={() => setHow(false)} />}
    <button className="card mo-card-tap" onClick={() => go?.({ tab: "plan", sub: "out" })}><span className="mo-split"><span>Projects and your plans<small className="meta block">{y.planned > 0 ? `${fmtK(y.planned)} in ${m.year.label}` : `none in ${m.year.label}`}; see and change them in Outlook</small></span><span>›</span></span></button>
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
  const setBudget = (key: string, v: number | null) => {
    const next = { ...plan.budgets };
    if (v == null) delete next[key]; else next[key] = Math.max(0, v);
    setPlan({ ...plan, budgets: next });
  };
  const other = m.benchmarks, rowFor = (key: string) => other?.rows.find((x) => x.key === key);
  const marksFor = (spent: number, x: NonNullable<MoneyFile["benchmarks"]>["rows"][number] | undefined): Mark[] => [{ key: "mine", label: "Your year", value: spent },
    ...(x && other ? [{ key: "size" as const, label: other.size_label, value: x.size }, { key: "top" as const, label: other.top_label, value: x.top }] : [])];
  // what runs the house is a need, not a budget: shown beside the same published figures
  const running = (other?.rows ?? []).filter((x) => !x.key).map((x) => ({ x, mine: sumOf((m.savings_review?.composition?.rows ?? []).filter((r) => r.s === x.name).map((r) => r.a)) })).filter((r) => r.mine > 0);
  const gaps = lines.map((l, k) => [l.name, r.solo[1][k] - r.solo[0][k]] as [string, number])
    .concat([["Saved for later", r.solo[1][n] - r.solo[0][n]]])
    .filter((g) => Math.abs(g[1]) >= 500).sort((x, y) => Math.abs(y[1]) - Math.abs(x[1])).slice(0, 3);
  const reset = () => setPlan({ ...plan, ratings: {}, later: [DEFAULT_RATING, DEFAULT_RATING], now: {}, budgets: {}, min_save: 15, lens: true, use: false });
  return <>
    <div className="card">
      <div className="meta">Saved with these budgets</div>
      <div className="mp-big">{fmtK(saved)} <small>a year</small></div>
      <div className="meta">{Math.abs(diff) < 500 ? "about the same as now" : `${fmtK(Math.abs(diff))} ${diff > 0 ? "more" : "less"} than now`}. In the fair middle {A} gets {Math.round(r.share[0] * 100)}% and {B} {Math.round(r.share[1] * 100)}% of what each would choose alone.</div>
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
    <h2>Budgets<small>slide to set</small></h2>
    <div className="card">
      {lines.map((l, k) => <div className="bud-row" key={l.key}>
        <div className="mo-split"><button className="lnk mp-nm" onClick={() => toCat(l.name)} aria-label={`${l.name}: open its spending`}>{l.name}</button>
          {plan.budgets[l.key] != null && <button className="lnk" onClick={() => setBudget(l.key, null)}>Use suggested {fmtK(Math.round(r.mid[k] / 100) * 100)}</button>}</div>
        <BudgetSlider label={l.name} value={b[k]} marks={marksFor(l.n12, rowFor(l.key))} onSet={(v) => setBudget(l.key, v)} />
      </div>)}
      <div className="bud-row">
        <div className="mo-split"><span>Never save less than</span><span className="mp-ctl">
          <button aria-label="Lower the least to save" onClick={() => setPlan({ ...plan, min_save: Math.max(0, plan.min_save - 5) })}>−</button>
          <b>{plan.min_save}%</b>
          <button aria-label="Raise the least to save" onClick={() => setPlan({ ...plan, min_save: Math.min(90, plan.min_save + 5) })}>+</button></span></div>
      </div>
    </div>
    <p className="note">A budget you have not moved is the suggested one: the fair middle of your two ratings.</p>
    {running.length > 0 && other && <><h2>Running the home<small>for comparison</small></h2>
      <div className="card">{running.map(({ x, mine }) => <div className="bud-row" key={x.name}>
        <button className="lnk mp-nm" onClick={() => toCat(x.name)} aria-label={`${x.name}: open its spending`}>{x.name}</button>
        <div className="bud-key">{marksFor(mine, x).map((k) => <span key={k.key}><i className={`bud-mark ${k.key}`} />{k.label} <b>{fmtK(k.value)}</b></span>)}</div>
      </div>)}</div></>}
    {other && <p className="note">Other households: {other.source}. Averages, not targets, and most live somewhere cheaper.</p>}
    <div className="card">
      <button className="mp-switch" role="switch" aria-checked={plan.lens} onClick={() => setPlan({ ...plan, lens: !plan.lens })}>
        <span className="mp-chk">{plan.lens ? "✓" : ""}</span><span><b>Long-term habit lens</b><br /><small className="meta">Health and memories count a bit more, habits a bit less</small></span></button>
      <button className="mp-switch" role="switch" aria-checked={plan.use} onClick={() => setPlan({ ...plan, use: !plan.use })}>
        <span className="mp-chk">{plan.use ? "✓" : ""}</span><span><b>Use these budgets in my plan</b><br /><small className="meta">Spend, Overview and Outlook follow them</small></span></button>
    </div>
    <button className="wide" onClick={reset} aria-label="Reset budgets to starting values">Back to starting values</button>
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
  const gap = (k: "fed" | "ca") => `${fmtK(Math.abs(t[k].cushion))} ${t[k].cushion < 0 ? "short" : "to spare"}`;
  return <>
  <Fold title="Federal and California" sub={`${gap("fed")} federal, ${gap("ca")} California`}>
    {side("fed", "Federal")}{side("ca", "California")}
    {bonusCaveat(t) && <p className="note">{bonusCaveat(t)}</p>}
    {t.actions.no_payment_needed && <div className="card"><b>No estimated payment needed to avoid a penalty</b><p className="meta">{t.actions.april_balance_due > 0 ? `Expected balance due with the return in April: ${fmtFull(t.actions.april_balance_due)}.` : `Expected refund with the return in April: about ${fmtFull(t.actions.april_refund ?? 0)}.`}</p></div>}
    <h3>Where withholding comes from</h3>
    <div className="card">{(["wade", "julie"] as const).map((person) => {
      const s = t.actions.stubs[person], source = s?.source === "stub" ? `Pay stub dated ${s.as_of}${s.period_estimated ? "; remaining pay per check estimated" : ""}` : `Estimated from the desk’s withholding calibration (${t.sources[person]?.basis ?? "calibrated pay"})`;
      return <div key={person} className="mp-line"><span>{person === "wade" ? "Wade" : "Julie"}<small className="meta">{source}</small></span><b>Fed {fmtK(s?.fed ?? t.sources[person]?.fed ?? 0)} · CA {fmtK(s?.ca ?? t.sources[person]?.ca ?? 0)}</b></div>;
    })}</div>
  </Fold>
  {t.awt && <Fold title="AWT rental" sub={`adds ${fmtK(t.awt.fed_added + t.awt.ca_added)} of income tax`}><div className="card">
      <div className="mp-line"><span>Taxable net</span><b>{fmtFull(t.awt.taxable_net)}</b></div>
      <div className="mp-line"><span>Added income tax, federal and CA</span><b>{fmtFull(t.awt.fed_added)} · {fmtFull(t.awt.ca_added)}</b></div>
      <div className="mp-line"><span>LLC California tax</span><b>{fmtFull(t.awt.llc_tax)}</b></div>
      <div className="mp-line"><span>Next due</span><b>{shortDate(t.awt.llc_next_due)}</b></div>
    </div></Fold>}
  <Fold title="Pay stubs and payments" sub={`${t.actions.entries.length} on file`}>
    <div className="card">{t.actions.entries.length ? t.actions.entries.map((entry) => <div className="mp-line" key={entry.id}>
      <span>{entry.who ? `${entry.who === "wade" ? "Wade" : "Julie"} stub · ${entry.as_of}` : `${entry.jurisdiction === "fed" ? "Federal" : "California"} payment · ${entry.date} · ${fmtFull(entry.amount ?? 0)}`}</span>
      <button className="lnk" disabled={!can || !send} onClick={() => void submit(moneyTaxRemove(entry.id), () => {})}>Remove</button>
    </div>) : <p className="meta">No stubs or manual payments yet.</p>}</div>
    <div className="mp-wide"><h3>Add a pay stub</h3>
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
    </form></div>
    {message && <p className="note" role="status">{message}</p>}
  </Fold>
  </>;
}

function Tax({ m, plan, setPlan, go, send, can, canTick }: P) {
  const t = taxRoom(m), d = deferral(m, plan.deferral_pct);
  const [room, setRoom] = useState<(typeof t.rows)[number] | null>(null);
  const next = m.bills.filter((b) => b.kind === "tax").sort((a, b) => a.date.localeCompare(b.date))[0], ye = m.tax.year_end;
  const st = m.tax.tracker ? taxStatus(m.tax.tracker) : ye ? { ok: ye.cushion >= 0, title: ye.cushion >= 0 ? "Covered: no estimated payment needed" : `Short by ${fmtK(-ye.cushion)} to avoid a penalty`, detail: `About ${fmtK(ye.owe_by_april)} due with the return in April. ${ye.basis}` } : null;
  return <>
    {st && <div className={`card mp-status ${st.ok ? "good" : "short"}`}><b>{st.title}</b><span className="meta block">{st.detail}</span></div>}
    {m.tax.priorities ? <MoneyDeferrals list={m.tax.priorities} m={m} plan={plan} send={canTick ? send : undefined} can={can} /> : <WhereItGoesCard m={m} plan={plan} />}
    <h2>Details<small>{m.year.label}</small></h2>
    <p className="note mp-phone">A new W-2, pay stub or estimated payment? Send Claude the file and it fills it in.</p>
    <Fold title="The year in numbers" sub={`about ${fmtK(m.tax.estimated_year)} of tax`}><div className="card">
      <div className="mp-line"><span>Estimated tax this year</span><b>{fmtK(m.tax.estimated_year)}</b></div>
      <div className="mp-line"><span>Unused room in tax accounts</span><b>{fmtK(t.unused)}</b></div>
      <div className="mp-line"><span>401(k) match, invested in January</span><b>{fmtK(m.income.match_january)}</b></div>
      {next && <div className="mp-line"><span>Next quarterly estimate, {shortDate(next.date)}</span><b>{fmtK(next.amount)}</b></div>}
    </div></Fold>
    <Fold title="By account" sub={`${fmtK(t.unused)} of room open`}>
      <div className="card flush">{t.rows.map((r) => <button className="mo-step tap" key={r.id} onClick={() => setRoom(r)} aria-label={`${r.label}: ${fmtK(r.planned)} of ${fmtK(r.limit)}. Open`}>
        <div className="mo-split"><span>{r.label}</span><span>{fmtK(r.planned)} <small>/ {fmtK(r.limit)}</small></span></div>
        <Bar value={r.planned} max={r.limit} label={`${r.label}: ${fmtK(r.planned)} of ${fmtK(r.limit)}`} />
        <div className="meta">{r.note}{r.open > 0 ? ` · ${fmtK(r.open)} open` : ""}</div>
      </button>)}{t.rows.length === 0 && <div className="meta">No contribution limits in the file.</div>}</div>
    </Fold>
    {m.tax.tracker && <TaxTrackerView m={m} send={send} can={can} />}
    <MoneyTaxLevers m={m} plan={plan} setPlan={setPlan} />
    <Fold title="Defer part of a bonus" sub="a what-if on deferred pay">
      <Seg label="Deferral share" value={plan.deferral_pct} opts={[[0, "None"], [10, "10%"], [25, "25%"], [50, "50%"]]} set={(v) => setPlan({ ...plan, deferral_pct: v })} />
      <div className="card">
        <div className="mp-line"><span>{d.month ? `${monthYear(d.month)} bonus` : "Bonus"}, before tax</span><b>{fmtK(d.bonus)}</b></div>
        <div className="mp-line"><span>Pay deferred</span><b>{fmtK(d.deferred)}</b></div>
        <div className="mp-line"><span>Tax postponed, about</span><b>{fmtK(d.taxPostponed)}</b></div>
        <div className="mp-line"><span>Less cash that year, about</span><b>{fmtK(d.cashLower)}</b></div>
      </div>
      <Why>A what-if only: it does not change the forecast. Elections close ahead of the pay.</Why>
    </Fold>
    {room && <Sheet title={room.label} onClose={() => setRoom(null)}>
      <div className="card flush">
        <div className="mo-row"><span className="t">Put in so far this year</span><span className="mo-num">{fmtFull(room.planned)}</span></div>
        <div className="mo-row"><span className="t">Limit for the year</span><span className="mo-num">{fmtFull(room.limit)}</span></div>
        <div className="mo-row"><span className="t">Room still open</span><b className="mo-num">{fmtFull(room.open)}</b></div>
      </div>
      {room.note && <p className="note">{room.note}</p>}
      <Why>Contributions the desk has seen in the ledger count as put in. Money for a year can often still go in until the tax deadline, so check the account's own rules before relying on the open room.</Why>
      <div className="row"><button onClick={() => { setRoom(null); go?.({ tab: "assets", view: "inv" }); }}>Open Assets ›</button><button onClick={() => { setRoom(null); go?.({ tab: "assets", view: "bs" }); }}>Balance sheet ›</button></div>
    </Sheet>}
  </>;
}

const LAST = "bm-money-plan-view";
const lastView = () => { try { return localStorage.getItem(LAST); } catch { return null; } };

export default function MoneyPlan(props: P & { initial?: string; sendDoc: DocSender; links?: Money["links"]; desk: MoneyFile; takesIncome: boolean }) {
  const [view, setView] = useState<PlanView>(() => planView(props.initial, lastView()));
  const [year, setYear] = useState(() => defaultPlanYear(props.m)), [w, setW] = useState(NO_WHATIF);
  const planned = planFor(props.m, year);
  useEffect(() => { try { localStorage.setItem(LAST, view); } catch { /* a per-phone convenience only */ } }, [view]);
  const pick = (v: PlanView) => { setView(v); window.scrollTo(0, 0); };
  return <div className="mp">
    <Seg label="Plan views" value={view} opts={VIEWS} set={pick} />
    {props.m.next_year && view === "bal" && <Seg label="Plan year" value={year} opts={[["this", props.m.year.label], ["next", props.m.next_year.label]]} set={setYear} />}
    {view === "out" && <Outlook {...props} w={w} setW={setW} />}
    {view === "tax" && <>
      <Tax {...props} />
      {props.m.tax_docs && <MoneyTaxDocs docs={props.m.tax_docs} send={props.sendDoc} can={props.can ?? false} />}
    </>}
    {view === "proj" && (!props.links || !props.send ? <div className="empty">Projects are not available yet.</div>
      : <MoneyProjectsTab links={props.links} plans={props.m.project_plans ?? []} send={props.send} can={props.can ?? false} />)}
    {view === "inc" && <MoneyIncome desk={props.desk} plan={props.plan} setPlan={props.setPlan} takes={props.takesIncome} />}
    {view === "bal" && <><Spend {...props} m={planned} all={props.m} /><Balance {...props} m={planned} /></>}
  </div>;
}
