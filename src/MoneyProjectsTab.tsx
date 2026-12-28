/* Plan > Projects: every project and group with its money so far; tap one for its page. */
import { useState } from "react";
import { Sheet } from "./Chrome.tsx";
import type { Sender } from "./Answer.tsx";
import ProjectPage from "./ProjectPage.tsx";
import { ProjectBar, ProjectTimeline } from "./ProjectViews.tsx";
import { isPlanned, projectBudget, projectRows } from "./lib/moneyProjects.ts";
import { fmtFull, monthYear, shortDate } from "./lib/moneyFormat.ts";
import type { Money } from "./lib/snapshot.ts";
import type { ProjectPlan } from "./lib/moneyTypes.ts";
import { Why } from "./Fold.tsx";

export default function MoneyProjectsTab({ links, plans, send, can }: { links: Money["links"]; plans: ProjectPlan[]; send: Sender; can: boolean }) {
  const [at, setAt] = useState<string | null>(null);
  const rows = projectRows(links, plans);
  const open = rows.find((r) => r.key === at);
  if (!rows.length) return <div className="empty">No projects or tags yet. Open a charge and add it to one.</div>;
  const planned = rows.filter(isPlanned), tags = rows.filter((r) => !isPlanned(r));
  return <>
    <ProjectTimeline plans={plans} open={(id) => { const r = rows.find((x) => x.plan?.id === id); if (r) setAt(r.key); }} />
    {planned.length > 0 && <>
      <h2>Planned<small>solid is paid, outline is still to pay</small></h2>
      <div className="card flush">{planned.map((r) => { const b = projectBudget(r), owes = !!b && b.planned > 0; return <button className="mo-step tap" key={r.key} onClick={() => setAt(r.key)} aria-label={`${r.name}: ${owes ? `${fmtFull(b.planned)} to pay` : `${fmtFull(r.spent)} spent`}. Open`}>
        <div className="mo-split"><span>{r.name}{r.plan!.status === "idea" ? <small className="meta"> · idea, not counted</small> : null}</span><span className="mo-num">{owes ? <>{fmtFull(b.planned)} <small>to pay</small></> : <>{fmtFull(r.spent)} <small>spent</small></>} ›</span></div>
        {b && <ProjectBar paid={b.paid} planned={b.planned} budget={b.budget} />}
        <div className="meta">{b ? `${fmtFull(b.paid)} paid${b.next ? ` · next ${fmtFull(b.next.amount)}, ${b.next.date.length > 7 ? shortDate(b.next.date) : `${monthYear(b.next.date)}, no day set`}` : ""}` : `${r.n} charge${r.n === 1 ? "" : "s"}`}{r.toCome > 0 ? ` · ${fmtFull(r.toCome)} expected in` : ""}</div>
      </button>; })}</div>
    </>}
    {tags.length > 0 && <>
      <h2>Tags<small>charges kept together, nothing forecast</small></h2>
      <div className="card flush">{tags.map((r) => <button className="mo-row tap" key={r.key} onClick={() => setAt(r.key)}>
        <span className="mo-split"><span className="mo-who"><span className="t">{r.name}</span><span className="meta">{r.n} charge{r.n === 1 ? "" : "s"}{r.plan?.status === "done" ? " · finished" : ""}</span></span><span className="mo-num">{fmtFull(r.spent)} ›</span></span>
      </button>)}</div>
    </>}
    <Why>To tag a charge, open it in Activity and tap a project or a tag.</Why>
    {open && <Sheet title={open.name} onClose={() => setAt(null)}><ProjectPage key={open.key} row={open} send={send} can={can} close={() => setAt(null)} /></Sheet>}
  </>;
}
