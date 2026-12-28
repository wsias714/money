/** Plan > Income: where each year's income comes from, what the desk assumes for it, a figure of your own where you know better, and
 *  gifts. `desk` is the file as the desk sent it; the screens beside this one use it with these changes applied (lib/income.ts). */
import { useState } from "react";
import { Sheet } from "./Chrome.tsx";
import { adjKey, marginal, SOURCES, withIncome, type Source } from "./lib/income.ts";
import { defaultPlanYear } from "./lib/moneyEngine.ts";
import { fmtFull, fmtK, localDay, monthYear } from "./lib/moneyFormat.ts";
import type { MoneyFile, PlanState } from "./lib/moneyTypes.ts";

/** What stands behind the desk's figure for one source. */
function basis(m: MoneyFile, year: NonNullable<MoneyFile["year"]>, key: Source): string {
  const p = year.parts!, ncpt = m.income_basis?.ncpt?.find((x) => x.year === year.label), awt = m.income_basis?.awt;
  if (key === "salary") return "Base pay on the pay grid.";
  if (key === "bonus") return "The cash bonus on the pay grid, paid December 31.";
  if (key === "ltip") return "The LTIP payment on the pay grid, paid in March.";
  if (key === "invest") return "Dividends and interest in taxable accounts, reinvested.";
  if (key === "ncpt") {
    if (p.ncpt_source === "estimate" && year.label !== m.data_through.slice(0, 4)) return "A placeholder: the practice has not published a plan for this year.";
    if (!ncpt) return "Pay and 401(k): the practice's books for the months gone by, its plan for the rest.";
    const which = p.ncpt_source === "carried" ? `The ${p.ncpt_plan_from ?? "last"} plan, repeated until the practice publishes one for ${year.label}` : "The practice's own plan";
    return `${which}: revenue ${fmtK(ncpt.revenue)}, running costs ${fmtK(ncpt.expenses)}, wages ${fmtK(ncpt.wages)}, 401(k) ${fmtK(ncpt.retirement)}. Counted here is pay and 401(k).`;
  }
  return awt ? `The rental's books. A month now: rent ${fmtFull(awt.rent)}, less running costs ${fmtFull(awt.operating)}, loan interest ${fmtFull(awt.interest)}, property tax ${fmtFull(awt.property_tax)} and LLC tax ${fmtFull(awt.llc_tax)}, so ${fmtFull(awt.net)} net.` : "The rental's books.";
}

function Figure({ label, desk, mine, why, onSet, onClose }: { label: string; desk: number; mine?: number; why: string; onSet: (v: number | null) => void; onClose: () => void }) {
  const [v, setV] = useState(String(Math.round(mine ?? desk)));
  const n = Number(v), ok = v.trim() !== "" && Number.isFinite(n) && Math.abs(n) <= 100_000_000;
  return <Sheet title={label} onClose={onClose}>
    <p className="note">{why}</p>
    <div className="card flush"><div className="mo-row"><span className="t">The desk's figure</span><span className="mo-num">{fmtFull(desk)}</span></div></div>
    <label className="mp-field">Your figure, a year before tax
      <input className="ans" type="number" inputMode="numeric" value={v} onChange={(e) => setV(e.target.value)} /></label>
    <div className="row"><button className="primary" disabled={!ok} onClick={() => { onSet(Math.round(n) === Math.round(desk) ? null : Math.round(n)); onClose(); }}>Use this figure</button>
      {mine != null && <button onClick={() => { onSet(null); onClose(); }}>Back to the desk's</button>}</div>
  </Sheet>;
}

export default function MoneyIncome({ desk, plan, setPlan, takes }: { desk: MoneyFile; plan: PlanState; setPlan: (p: PlanState) => void; takes: boolean }) {
  const [which, setWhich] = useState(() => defaultPlanYear(desk)), [open, setOpen] = useState<Source | null>(null);
  const [name, setName] = useState(""), [amt, setAmt] = useState(""), [ym, setYm] = useState(() => localDay().slice(0, 7));
  const year = which === "next" && desk.next_year ? desk.next_year : desk.year;
  const parts = year.parts;
  if (!parts) return <div className="empty">The desk has not sent the year's income line by line yet.</div>;
  const shown = withIncome(desk, plan), now = which === "next" && shown.next_year ? shown.next_year : shown.year, mine = now.parts!;
  const gifts = plan.gifts ?? [], inYear = gifts.filter((g) => g.on && g.ym.startsWith(year.label)).reduce((s, g) => s + g.amt, 0);
  const total = SOURCES.reduce((s, [k]) => s + mine[k], 0) + mine.employer;
  const setAdj = (key: Source, v: number | null) => {
    const next = { ...(plan.income_adj ?? {}) };
    if (v == null) delete next[adjKey(year.label, key)]; else next[adjKey(year.label, key)] = v;
    setPlan({ ...plan, income_adj: next });
  };
  const add = () => {
    setPlan({ ...plan, gifts: [...gifts, { name: name.trim().slice(0, 60), amt: Math.round(Number(amt)), ym, on: true }] });
    setName(""); setAmt("");
  };
  const ready = !!name.trim() && Number(amt) > 0 && Number(amt) <= 100_000_000 && /^\d{4}-\d{2}$/.test(ym);
  return <>
    {desk.next_year && <div className="mo-seg" role="group" aria-label="Income year">
      {(["this", "next"] as const).map((k) => <button key={k} aria-pressed={which === k} onClick={() => setWhich(k)}>{k === "this" ? desk.year.label : desk.next_year!.label}</button>)}
    </div>}
    <div className="card">
      <div className="meta">{year.label} income before tax</div>
      <div className="mp-big">{fmtK(total)}</div>
      <div className="meta">Tax about {fmtK(mine.taxes)}{inYear > 0 ? `; gifts ${fmtK(inYear)} on top, untaxed` : ""}.</div>
    </div>
    <h2>Where it comes from<small>{takes ? "tap to change" : "the desk's figures"}</small></h2>
    <div className="card flush">
      {SOURCES.map(([k, label]) => {
        const own = plan.income_adj?.[adjKey(year.label, k)];
        const body = <span className="mo-split"><span className="mo-who"><span className="t">{label}</span><span className="meta">{own != null && mine[k] !== parts[k] ? `your figure; the desk has ${fmtK(parts[k])}` : basis(desk, year, k)}</span></span><span className="mo-num">{fmtFull(mine[k])}{takes ? " ›" : ""}</span></span>;
        return takes ? <button className="mo-row tap" key={k} onClick={() => setOpen(k)}>{body}</button> : <div className="mo-row" key={k}>{body}</div>;
      })}
      <div className="mo-row"><span className="mo-split"><span className="mo-who"><span className="t">Employer 401(k) and HSA</span><span className="meta">From recent months.</span></span><span className="mo-num">{fmtFull(mine.employer)}</span></span></div>
    </div>
    <h2>Gifts<small>money in that is not pay</small></h2>
    <div className="card flush">
      {gifts.map((g, i) => <div className="mo-row" key={`${g.name}-${i}`}><span className="mo-split">
        <span className="mo-who"><span className="t">{g.name}</span><span className="meta">{monthYear(g.ym)}{g.on ? "" : " · not counted"}</span></span><span className="mo-num">{fmtFull(g.amt)}</span></span>
        {takes && <div className="row"><button onClick={() => setPlan({ ...plan, gifts: gifts.map((x, j) => (j === i ? { ...x, on: !x.on } : x)) })}>{g.on ? "Do not count" : "Count it"}</button>
          <button onClick={() => setPlan({ ...plan, gifts: gifts.filter((_, j) => j !== i) })}>Remove</button></div>}</div>)}
      {!gifts.length && <div className="meta p">None yet. A gift adds to cash in its month and to what the year has to spend.</div>}
    </div>
    {takes ? <div className="card">
      <label className="mp-field">From whom or what for<input className="ans" value={name} maxLength={60} placeholder="e.g. family gift" onChange={(e) => setName(e.target.value)} /></label>
      <label className="mp-field">Amount<input className="ans" type="number" inputMode="numeric" min="0" value={amt} onChange={(e) => setAmt(e.target.value)} /></label>
      <label className="mp-field">Month<input className="ans" type="month" value={ym} onChange={(e) => setYm(e.target.value)} /></label>
      <button className="wide" disabled={!ready} onClick={add}>Add a gift</button>
    </div> : <p className="note">Changing figures and adding gifts waits on the desk; it updates within a few minutes.</p>}
    <p className="note">Outlook and Budgets follow these. Tax on a changed figure is estimated at {Math.round(marginal(desk) * 100)}%. The Wealth forecast keeps the desk's figures.</p>
    {open && <Figure label={`${SOURCES.find(([k]) => k === open)![1]}, ${year.label}`} desk={parts[open]} mine={plan.income_adj?.[adjKey(year.label, open)]} why={basis(desk, year, open)} onSet={(v) => setAdj(open, v)} onClose={() => setOpen(null)} />}
  </>;
}
