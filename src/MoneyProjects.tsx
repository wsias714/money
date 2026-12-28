/* Every plan in one list on Outlook: the projects on a timeline with their detail (files the desk keeps), then the one-off plans
   added on the phone. All maths is in lib/moneyEngine.ts. */
import { useState } from "react";
import { Sheet } from "./Chrome.tsx";
import MoneyProjectEdit from "./MoneyProjectEdit.tsx";
import { ProjectRing } from "./ProjectViews.tsx";
import type { Sender } from "./Answer.tsx";
import { activePlans, atCase, itemMonth, lineIndex, type Case } from "./lib/moneyEngine.ts";
import { cashPath, lowest as lowestOf } from "./lib/whereItGoes.ts";
import type { MoneyFile, PlanItem, PlanState, ProjectLine, ProjectPlan } from "./lib/moneyTypes.ts";
import { fmtFull, fmtK, monthYear, shortDate } from "./lib/moneyFormat.ts";

const CLASS = { home: "Home", travel: "Travel", awt: "AWT", other: "Other" } as const;
const sum = (lines: ProjectLine[]) => lines.reduce((s, x) => s + x.remaining, 0);
const toPay = (p: ProjectPlan) => sum(p.lines.filter((x) => !x.in));
const toCome = (p: ProjectPlan) => sum(p.lines.filter((x) => x.in));
const when = (x: ProjectLine) => (x.in && x.earliest && x.latest ? `${monthYear(x.earliest)} to ${monthYear(x.latest)}` : monthYear(x.date));
const W = 300, PAD = 8;

function Lane({ m, p, months, open }: { m: MoneyFile; p: ProjectPlan; months: number; open: () => void }) {
  const at = (i: number) => PAD + (Math.max(0, Math.min(months - 1, i)) * (W - 2 * PAD)) / (months - 1);
  const idx = (ym: string) => m.forecast.months.findIndex((r) => r.month === ym.slice(0, 7));
  const out = new Map<number, number>();
  for (const x of p.lines) {
    const i = !x.in && x.remaining > 0 ? lineIndex(m, x) : null;
    if (i != null && i < months) out.set(Math.max(0, i), (out.get(Math.max(0, i)) ?? 0) + x.remaining);
  }
  // Amounts sit under their dot, pushed right when the last one is in the way (neighbouring months are closer than a label).
  let right = 0;
  const labels = [...out].sort((a, b) => a[0] - b[0]).map(([i, v]) => {
    const text = fmtK(v), half = (text.length * 6) / 2, x = Math.max(at(i), right + half + 6, half);
    right = x + half;
    return { i, text, x };
  });
  const coming = p.lines.filter((x) => x.in && x.remaining > 0 && !x.late && (lineIndex(m, x) ?? months) < months);
  return <button className="mp-lane" onClick={open}>
    <div className="mp-line"><span><b>{p.name}</b> <span className="chip">{CLASS[p.class]}</span>{p.status !== "active" && <span className="chip">idea, not counted</span>}{p.sent && <span className="chip info">sent</span>}{p.lines.some((x) => x.late) && <span className="chip bad">late</span>}</span><span>{fmtK(toPay(p))} to pay ›</span></div>
    <svg viewBox={`0 0 ${W} 30`} aria-hidden="true">
      <line x1={PAD} x2={W - PAD} y1="10" y2="10" />
      {coming.map((x, i) => {
        const a = at(idx(x.earliest ?? x.date)), last = idx(x.latest ?? x.date), b = at(last < 0 ? months - 1 : last), c = at(lineIndex(m, x) ?? 0);
        return <g key={i}><rect x={a - 5} y="3" width={Math.max(10, b - a + 10)} height="14" rx="4" /><path d={`M${c} 4l6 6-6 6-6-6z`} /></g>;
      })}
      {labels.map((l) => <g key={l.i}><circle cx={at(l.i)} cy="10" r="5" /><text x={l.x} y="28" textAnchor="middle">{l.text}</text></g>)}
    </svg>
  </button>;
}

function Detail({ m, plan, p, close, send, can }: { m: MoneyFile; plan: PlanState; p: ProjectPlan; close: () => void; send?: Sender; can?: boolean }) {
  const [editing, setEditing] = useState(false);
  const others = activePlans(m).filter((x) => x.id !== p.id);
  const lowest = (list: ProjectPlan[]) => lowestOf(cashPath(m, plan, list)).cash;
  const open = p.lines.filter((x) => !x.in && x.remaining > 0);
  const quoted = sum(open.filter((x) => x.state === "quoted")), guess = sum(open.filter((x) => x.state !== "quoted"));
  const e = p.estimate;
  const range = (x: ProjectLine) => (!x.in && x.low != null && x.high != null && x.low !== x.high ? ` · ${fmtFull(x.low)} to ${fmtFull(x.high)}` : "");
  if (editing && send) return <Sheet title={`Edit ${p.name}`} onClose={close}><MoneyProjectEdit key={p.token} p={p} send={send} can={can ?? false} close={() => setEditing(false)} /></Sheet>;
  return <Sheet title={p.name} onClose={close}>
    <div className="meta">{CLASS[p.class]} · {p.status}{p.sent ? " · sent, waiting for the desk" : ""}</div>
    {e && <div className="mo-tiles t3">{(["low", "likely", "high"] as const).map((k) => <div className="mo-tile" key={k}><span className="meta">{k === "low" ? "Low" : k === "high" ? "High" : "Likely"}</span><b>{fmtK(e[k] ?? 0)}</b></div>)}</div>}
    <div className="card">
      <ProjectRing paid={p.paid} planned={toPay(p)} budget={p.estimate?.likely ?? p.paid + toPay(p)} />
      <div className="mp-line"><span>Paid</span><b>{fmtFull(p.paid)}</b></div>
      <div className="mp-line"><span>Quoted, to pay</span><b>{fmtFull(quoted)}</b></div>
      <div className="mp-line"><span>Still a guess</span><b>{fmtFull(guess)}</b></div>
      {p.unscheduled > 0 && <div className="mp-line"><span>Not scheduled yet, not counted</span><b>{fmtFull(p.unscheduled)}</b></div>}
      {toCome(p) > 0 && <div className="mp-line"><span>Money expected in, not counted until it arrives</span><b>{fmtFull(toCome(p))}</b></div>}
    </div>
    {p.status !== "done" && m.forecast.months.length > 0 && <>
      <h2>Lowest cash ahead</h2>
      <div className="card">
        {p.status === "idea" && <div className="meta">If you go ahead (not counted yet)</div>}
        {(["low", "likely", "high"] as const).map((k) => <div className="mp-line" key={k}><span>{k === "low" ? "At low costs" : k === "high" ? "At high costs" : "At likely costs"}</span><b>{fmtFull(lowest([...others, atCase(p, k)]))}</b></div>)}
        <div className="mp-line"><span>Without this project</span><b>{fmtFull(lowest(others))}</b></div>
      </div>
    </>}
    <h2>Dated items</h2>
    <div className="card flush">
      {p.lines.map((x, i) => <div className="mo-row" key={i}>
        <span><span className="t">{x.label}</span><span className="meta"> · {when(x)} · {x.in ? "not certain" : x.done ? "done" : x.state}{range(x)}{x.late ? " · late" : ""}{!x.in && (x.paid ?? (x.state === "paid" ? 0 : x.amount - x.remaining)) > 0 ? ` · ${fmtFull(x.paid ?? x.amount - x.remaining)} paid` : ""}{x.in && x.low != null && x.high != null ? ` · could be ${fmtFull(x.low)} to ${fmtFull(x.high)}` : ""}</span></span>
        <span className="mo-num">{x.in ? "+" : "−"}{fmtFull(x.amount)}</span></div>)}
    </div>
    <p className="note">{p.updated_at ? `Updated ${shortDate(p.updated_at)}. ` : ""}</p>
    {send && p.token && <div className="row"><button className="primary" onClick={() => setEditing(true)}>Edit this plan</button></div>}
  </Sheet>;
}

export default function MoneyProjects({ m, plan, months, cas, send, can, mine, openMine, add }: { m: MoneyFile; plan: PlanState; months: number; cas: Case; send?: Sender; can?: boolean; mine: PlanItem[]; openMine: (x: PlanItem) => void; add: () => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const plans = (m.project_plans ?? []).filter((p) => p.status === "active" || p.status === "idea");
  const shown = plans.map((p) => atCase(p, cas));
  const warnings = m.project_plan_warnings ?? [];
  const n = Math.min(months, m.forecast.months.length);
  const classes = (Object.keys(CLASS) as (keyof typeof CLASS)[])
    .map((c) => [CLASS[c], shown.filter((p) => p.class === c && p.status === "active").reduce((s, p) => s + toPay(p), 0)] as const).filter(([, v]) => v > 0);
  const p = plans.find((x) => x.id === open);
  return <>
    <h2>Projects and plans<small>{classes.map(([l, v]) => `${l} ${fmtK(v)}`).join(" · ")}</small></h2>
    {warnings.map((w) => <p className="note bad" key={w}>{w}</p>)}
    {plans.length > 0 && n > 1 && <div className="card">
      {shown.map((x) => <Lane key={x.id} m={m} p={x} months={n} open={() => setOpen(x.id)} />)}
      <div className="meta">● to pay · ◇ expected in. {monthYear(m.forecast.months[0].month)} to {monthYear(m.forecast.months[n - 1].month)}{m.current?.month ? `; the first dot includes what is still due in ${monthYear(m.current.month)}` : ""}.</div>
    </div>}
    {mine.length > 0 && <div className="card flush">{mine.map((x) => <button key={x.id} className="mo-row tap" onClick={() => openMine(x)}><span className="mo-split"><span className="mo-who"><span className="t">{x.name}</span><span className="meta">{monthYear(itemMonth(m, x))}{x.on ? "" : " · not counted"}</span></span><span className="mo-num">{fmtK(x.amt)} ›</span></span></button>)}</div>}
    <button className="wide" onClick={add}>Add a plan</button>
    {p && <Detail m={m} plan={plan} p={p} close={() => setOpen(null)} send={send} can={can} />}
  </>;
}
