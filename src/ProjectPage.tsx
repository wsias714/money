/** One project on one page: the budget bar, the next payment, its charges (each opens), and editing in place. */
import { useState } from "react";
import { ChargeLine } from "./SpendDrill.tsx";
import MoneyProjectEdit from "./MoneyProjectEdit.tsx";
import type { Sender } from "./Answer.tsx";
import { moneyGroupDelete, moneyGroupRename } from "./lib/inbox.ts";
import { projectBudget, type ProjectRow } from "./lib/moneyProjects.ts";
import { fmtFull, monthYear, shortDate } from "./lib/moneyFormat.ts";

const when = (d: string) => (d.length > 7 ? shortDate(d) : monthYear(d));

/** Paid solid, still planned faint, on one scale with the budget. */
export function BudgetBar({ paid, planned, budget }: { paid: number; planned: number; budget: number }) {
  const max = Math.max(budget, paid + planned, 1), a = (Math.max(0, paid) / max) * 100, b = (Math.max(0, planned) / max) * 100;
  return <svg className="pr-bar" viewBox="0 0 100 8" preserveAspectRatio="none" role="img" aria-label={`Paid ${fmtFull(paid)}, still planned ${fmtFull(planned)}, budget ${fmtFull(budget)}`}>
    <rect className="bg" width="100" height="8" /><rect className={paid > budget ? "over" : "paid"} width={a} height="8" /><rect className="planned" x={a} width={b} height="8" />
  </svg>;
}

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

export default function ProjectPage({ row, send, can, close }: { row: ProjectRow; send: Sender; can: boolean; close: () => void }) {
  const [edit, setEdit] = useState(false);
  const b = projectBudget(row), plan = row.plan;
  if (edit && plan) return <MoneyProjectEdit key={plan.token} p={plan} send={send} can={can} close={() => setEdit(false)} />;
  return <>
    {b ? <div className="card">
      <div className="mo-split"><span>Budget</span><b className="mo-num">{fmtFull(b.budget)}</b></div>
      <BudgetBar paid={b.paid} planned={b.planned} budget={b.budget} />
      <div className="mo-split"><span>Paid</span><span className="mo-num">{fmtFull(b.paid)}</span></div>
      {b.planned > 0 && <div className="mo-split"><span>Still planned</span><span className="mo-num">{fmtFull(b.planned)}</span></div>}
      <div className="mo-split"><span>{b.left < 0 ? "Over budget" : "Left in the budget"}</span><b className={`mo-num${b.left < 0 ? " down" : ""}`}>{fmtFull(Math.abs(b.left))}</b></div>
      {b.extra > 0 && <div className="mo-split"><span>Tagged, not counted in the plan</span><span className="mo-num">{fmtFull(b.extra)}</span></div>}
      {row.toCome > 0 && <div className="mo-split"><span>Expected back</span><span className="mo-num">{fmtFull(row.toCome)}</span></div>}
    </div> : <div className="card"><div className="mo-split"><span>Spent so far</span><b className="mo-num">{fmtFull(row.spent)}</b></div></div>}
    {b?.next && <><h2>Next payment</h2><div className="card"><div className="mo-split"><span className="mo-who"><span className="t">{b.next.label}</span><span className={`meta${b.next.late ? " soon" : ""}`}>{when(b.next.date)}{b.next.late ? " · late" : ""}</span></span><b className="mo-num">{fmtFull(b.next.amount)}</b></div></div></>}
    <h2>Charges<small>{row.n}</small></h2>
    <div className="card flush">{row.charges.length ? row.charges.map((c, i) => <ChargeLine key={`${c.date}-${i}`} c={{ d: c.date, a: c.amount ?? 0, v: c.merchant }} />)
      : <div className="meta p">No charges tagged yet. Open a charge and tap this project.</div>}
      {row.n > row.charges.length && <div className="meta p">Showing the newest {row.charges.length} of {row.n}.</div>}</div>
    {plan ? plan.token && <button className="btn" onClick={() => setEdit(true)}>Edit name and payments</button>
      : row.own && !row.key.startsWith("new:") && <GroupTools key={row.name} row={row} send={send} can={can} close={close} />}
  </>;
}
