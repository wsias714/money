/* Plan > Projects: every project and group with its money so far; tap one for its page. */
import { useState } from "react";
import { Sheet } from "./Chrome.tsx";
import type { Sender } from "./Answer.tsx";
import ProjectPage, { BudgetBar } from "./ProjectPage.tsx";
import { projectBudget, projectRows } from "./lib/moneyProjects.ts";
import { fmtFull } from "./lib/moneyFormat.ts";
import type { Money } from "./lib/snapshot.ts";
import type { ProjectPlan } from "./lib/moneyTypes.ts";
import { Why } from "./Fold.tsx";

export default function MoneyProjectsTab({ links, plans, send, can }: { links: Money["links"]; plans: ProjectPlan[]; send: Sender; can: boolean }) {
  const [at, setAt] = useState<string | null>(null);
  const rows = projectRows(links, plans);
  const open = rows.find((r) => r.key === at);
  if (!rows.length) return <div className="empty">No projects yet. Open a charge and add it to a group.</div>;
  return <>
    <div className="card flush">{rows.map((r) => { const b = projectBudget(r); return <button className="mo-step tap" key={r.key} onClick={() => setAt(r.key)} aria-label={`${r.name}: ${fmtFull(r.spent)} spent. Open`}>
      <div className="mo-split"><span>{r.name}{r.plan && r.plan.status !== "active" ? <small className="meta"> · {r.plan.status}</small> : null}</span><span className="mo-num">{fmtFull(r.spent)} ›</span></div>
      {b && <BudgetBar paid={b.paid} planned={b.planned} budget={b.budget} />}
      <div className="meta">{b ? `of ${fmtFull(b.budget)}${b.next ? ` · next ${fmtFull(b.next.amount)}` : ""}` : `${r.n} charge${r.n === 1 ? "" : "s"}`}{r.toCome > 0 ? ` · ${fmtFull(r.toCome)} expected in` : ""}</div>
    </button>; })}</div>
    <Why>To add a charge, open it in Activity and tap the project.</Why>
    {open && <Sheet title={open.name} onClose={() => setAt(null)}><ProjectPage key={open.key} row={open} send={send} can={can} close={() => setAt(null)} /></Sheet>}
  </>;
}
