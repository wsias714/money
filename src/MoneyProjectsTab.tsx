/* Plan > Projects: every project and group on one screen with its running total; open one for its charges, rename it,
   or change its plan. */
import { useState } from "react";
import { Sheet } from "./Chrome.tsx";
import type { Sender } from "./Answer.tsx";
import MoneyProjectEdit from "./MoneyProjectEdit.tsx";
import { moneyGroupDelete, moneyGroupRename } from "./lib/inbox.ts";
import { projectRows, type ProjectRow } from "./lib/moneyProjects.ts";
import { fmtFull, shortDate } from "./lib/moneyFormat.ts";
import { shopName } from "./lib/shopName.ts";
import type { Money } from "./lib/snapshot.ts";
import type { ProjectPlan } from "./lib/moneyTypes.ts";

/** Rename or delete a group made on the phone that has no plan (a plan is renamed with its plan, below). Delete asks twice. */
function GroupTools({ row, send, can }: { row: ProjectRow; send: Sender; can: boolean }) {
  const [name, setName] = useState(row.name);
  const [sure, setSure] = useState(false);
  const [msg, setMsg] = useState("");
  const run = async (p: Parameters<Sender>[0], ok: string) => { const m = await send(p); setMsg(m || ok); setSure(false); };
  return <div className="hs-link">
    <div className="row mo-newgroup"><input className="ans" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} aria-label={`New name for ${row.name}`} />
      <button disabled={!can || !name.trim() || name.trim() === row.name} onClick={() => void run(moneyGroupRename(row.key, name), "Rename sent. The desk applies it within 15 minutes.")}>Rename</button></div>
    <div className="row">{sure
      ? <><button className="danger" disabled={!can} onClick={() => void run(moneyGroupDelete(row.key), "Delete sent. The desk applies it within 15 minutes.")}>Yes, delete {row.name}</button><button onClick={() => setSure(false)}>Keep it</button></>
      : <button disabled={!can} onClick={() => setSure(true)}>Delete this group</button>}</div>
    {sure && <div className="meta">The charges stay; they just stop being in this group.</div>}
    {msg && <div className="meta ok">{msg}</div>}
  </div>;
}

export default function MoneyProjectsTab({ links, plans, send, can }: { links: Money["links"]; plans: ProjectPlan[]; send: Sender; can: boolean }) {
  const [editing, setEditing] = useState<string | null>(null);
  const rows = projectRows(links, plans);
  const plan = plans.find((p) => p.id === editing);
  if (!rows.length) return <div className="empty">No projects yet. Open a charge and add it to a group.</div>;
  return <>
    <div className="card flush">{rows.map((r) => <details className="more pr-row" key={r.key}>
      <summary><span><span className="t">{r.name}</span><span className="meta block">{r.n} charge{r.n === 1 ? "" : "s"}{r.toPay > 0 ? ` · ${fmtFull(r.toPay)} still planned` : ""}{r.toCome > 0 ? ` · ${fmtFull(r.toCome)} expected in` : ""}{r.plan && r.plan.status !== "active" ? ` · ${r.plan.status}` : ""}</span></span>
        <span className="mo-num">{fmtFull(r.spent)}<small className="meta block">spent</small></span></summary>
      {r.plan && r.toPay > 0 && <div className="mo-split pr-total"><span>Spent plus still planned</span><b>{fmtFull(r.spent + r.toPay)}</b></div>}
      {r.charges.length > 0 ? <div className="pr-charges">{r.charges.map((c, i) => <div className="mo-row" key={`${c.date}-${i}`}><span className="mo-split">
        <span><span className="t">{shopName(c.merchant).name}</span><span className="meta"> · {shortDate(c.date)}</span></span>
        <span className="mo-num">{c.amount == null ? "–" : fmtFull(c.amount)}<small className="meta block">{fmtFull(c.total)} total</small></span></span></div>)}
        {r.n > r.charges.length && <div className="meta">Showing the newest {r.charges.length} of {r.n}.</div>}
      </div> : <div className="meta">No charges tagged yet.</div>}
      {r.plan ? r.plan.token && <div className="row"><button onClick={() => setEditing(r.plan!.id)}>Edit name and plan</button></div>
        : r.own && <GroupTools key={r.name} row={r} send={send} can={can} />}
    </details>)}</div>
    <p className="note">To add a charge, open it in Activity and tap the project. A plan is also in Outlook.</p>
    {plan && <Sheet title={`Edit ${plan.name}`} onClose={() => setEditing(null)}><MoneyProjectEdit key={plan.token} p={plan} send={send} can={can} close={() => setEditing(null)} /></Sheet>}
  </>;
}
