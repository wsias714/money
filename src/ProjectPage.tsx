/** One project on one page: the budget bar, the next payment, its charges (each opens), and editing in place. */
import { useState } from "react";
import { ChargeLine } from "./SpendDrill.tsx";
import MoneyProjectEdit from "./MoneyProjectEdit.tsx";
import PlanPayments from "./PlanPayments.tsx";
import { ProjectRing } from "./ProjectViews.tsx";
import { useSent, type Sender } from "./Answer.tsx";
import { moneyGroupDelete, moneyGroupRename, moneyProjectPlan } from "./lib/inbox.ts";
import { isPlanned, projectBudget, type ProjectRow } from "./lib/moneyProjects.ts";
import { lineEdits } from "./lib/moneyPlanEdit.ts";
import { rememberPlanStatus } from "./usePendingPlans.ts";
import type { ProjectPlan } from "./lib/moneyTypes.ts";
import { fmtFull } from "./lib/moneyFormat.ts";

/** Rename or delete a group made on the phone that has no plan (a plan is renamed with its plan). Delete asks twice. */
function GroupTools({ row, send, can, close }: { row: ProjectRow; send: Sender; can: boolean; close: () => void }) {
  const [name, setName] = useState(row.name);
  const [sure, setSure] = useState(false);
  const [msg, setMsg] = useState("");
  const run = async (p: Parameters<Sender>[0], then: () => void) => { const m = await send(p); setMsg(m); setSure(false); if (!m) then(); };
  return <div className="hs-link">
    <div className="row mo-newgroup"><input className="ans" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} aria-label={`New name for ${row.name}`} />
      <button disabled={!can || !name.trim() || name.trim() === row.name} onClick={() => void run(moneyGroupRename(row.key, name), () => setMsg("Renamed."))}>Rename</button></div>
    <div className="row">{sure
      ? <><button className="danger" disabled={!can} onClick={() => void run(moneyGroupDelete(row.key), close)}>Yes, delete {row.name}</button><button onClick={() => setSure(false)}>Keep it</button></>
      : <button disabled={!can} onClick={() => setSure(true)}>Delete this group</button>}</div>
    {sure && <div className="meta">The charges stay; they just stop being in this group.</div>}
    {msg && <div className="meta">{msg}</div>}
  </div>;
}

/** Stop forecasting a project but keep its charges together: the desk files the plan as done. Asks twice. */
function KeepAsTag({ plan, send, can }: { plan: ProjectPlan; send: Sender; can: boolean }) {
  const [sure, setSure] = useState(false), [msg, setMsg] = useState("");
  const { waiting, mark } = useSent();
  const key = `tag:${plan.id}:${plan.token}`;
  if (waiting(key)) return <div className="meta ok" role="status">Saved. It moves to Tags and leaves the forecast.</div>;
  const keep = async () => {
    const lines = lineEdits(plan.lines.map((x) => ({ n: x.n, label: x.label, date: x.date, amount: String(x.amount), low: String(x.low ?? x.amount), high: String(x.high ?? x.amount), state: x.state, in: x.in })));
    const m = await send(moneyProjectPlan(plan.id, plan.token ?? "", "done", lines));
    setMsg(m);
    if (!m) { mark(key); rememberPlanStatus(plan, "done"); }
  };
  return <>
    {sure ? <div className="row"><button className="primary" disabled={!can} onClick={() => void keep()}>Yes, stop planning it</button><button onClick={() => setSure(false)}>Keep planning</button></div>
      : <button className="btn" disabled={!can} onClick={() => setSure(true)}>Stop planning, keep as a tag</button>}
    {sure && <div className="meta">Payments not yet made leave the forecast. The charges stay tagged.</div>}
    {msg && <div className="meta err">{msg}</div>}
  </>;
}

export default function ProjectPage({ row, send, can, close }: { row: ProjectRow; send: Sender; can: boolean; close: () => void }) {
  const [edit, setEdit] = useState(false);
  // a finished plan reads as a tag: what was spent, no budget ring
  const plan = row.plan, b = plan?.status === "done" ? null : projectBudget(row);
  if (edit && plan) return <MoneyProjectEdit key={plan.token} p={plan} send={send} can={can} close={() => setEdit(false)} />;
  const live = !!plan && plan.status !== "done";
  // the payments above already name every tagged charge: don't list them twice
  const named = live ? plan.lines.reduce((s, x) => s + (x.by?.length ?? 0), 0) + (plan.other?.length ?? 0) : 0;
  const listed = live && row.n > 0 && named >= row.n;
  return <>
    {b ? <div className="card">
      <ProjectRing paid={b.paid} planned={b.planned} budget={b.budget} />
      <div className="mo-split"><span>Budget</span><b className="mo-num">{fmtFull(b.budget)}</b></div>
      <div className="mo-split"><span>Paid</span><span className="mo-num">{fmtFull(b.paid)}</span></div>
      {b.planned > 0 && <div className="mo-split"><span>Still planned</span><span className="mo-num">{fmtFull(b.planned)}</span></div>}
      {Math.abs(b.left) >= 1 && <div className="mo-split"><span>{b.left < 0 ? "Over budget" : "Not yet planned"}</span><b className={`mo-num${b.left < 0 ? " down" : ""}`}>{fmtFull(Math.abs(b.left))}</b></div>}
      {b.extra > 0 && <div className="mo-split"><span>Tagged, not counted in the plan</span><span className="mo-num">{fmtFull(b.extra)}</span></div>}
      {row.toCome > 0 && <div className="mo-split"><span>Expected back</span><span className="mo-num">{fmtFull(row.toCome)}</span></div>}
    </div> : <div className="card"><div className="mo-split"><span>Spent so far</span><b className="mo-num">{fmtFull(row.spent)}</b></div></div>}
    {live && <PlanPayments plan={plan} send={send} can={can} />}
    {!listed && <><h2>{live ? "Tagged charges" : "Charges"}<small>{row.n}</small></h2>
    <div className="card flush">{row.charges.length ? row.charges.map((c, i) => <ChargeLine key={`${c.date}-${i}`} c={{ d: c.date, a: c.amount ?? 0, v: c.merchant }} />)
      : <div className="meta p">No charges tagged yet. Open a charge and tap this project.</div>}
      {row.n > row.charges.length && <div className="meta p">Showing the newest {row.charges.length} of {row.n}.</div>}</div></>}
    {plan ? plan.token && <><button className="btn" onClick={() => setEdit(true)}>Edit name and payments</button>
        {isPlanned(row) && <KeepAsTag plan={plan} send={send} can={can} />}</>
      : row.own && !row.key.startsWith("new:") && <GroupTools key={row.name} row={row} send={send} can={can} close={close} />}
  </>;
}
