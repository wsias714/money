/* Change one project's name, status and payments from the phone. Nothing is written here: the edit goes to the desk, which checks it
   against the plan file it holds and refuses it if the file has changed since this phone read it. */
import { useState } from "react";
import { useSent, type Sender } from "./Answer.tsx";
import { moneyProjectName, moneyProjectPlan, type PlanLineEdit } from "./lib/inbox.ts";
import { rememberPlanStatus } from "./usePendingPlans.ts";
import { editProblem, joinDate, lineEdits } from "./lib/moneyPlanEdit.ts";
import type { ProjectPlan } from "./lib/moneyTypes.ts";
import { fmtFull } from "./lib/moneyFormat.ts";

type Row = { n?: number; label: string; date: string; amount: string; low: string; high: string; state: string; in?: boolean };

export default function MoneyProjectEdit({ p, send, can, close }: { p: ProjectPlan; send: Sender; can: boolean; close: () => void }) {
  const { waiting, mark } = useSent();
  const key = `plan:${p.id}:${p.token}`;
  const [name, setName] = useState(p.name);
  const [status, setStatus] = useState<string>(p.status);
  const [first] = useState<Row[]>(() => p.lines.map((x) => ({ n: x.n, label: x.label, date: x.date, amount: String(x.amount),
    low: String(x.low ?? x.amount), high: String(x.high ?? x.amount), state: x.state, in: x.in })));
  const [rows, setRows] = useState<Row[]>(first);
  const [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const set = (i: number, patch: Partial<Row>) => setRows((r) => r.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  // a finished payment is left as it is here (its charge is set on the project page); it stays in `rows` so saving keeps it
  const isDone = (n: number | undefined) => n != null && !!p.lines.find((x) => x.n === n)?.done;
  const save = async () => {
    const renamed = name.trim() !== p.name;
    if (!name.trim()) { setErr("The project needs a name."); return; }
    const nameOnly = renamed && status === p.status && JSON.stringify(rows) === JSON.stringify(first);
    const lines: PlanLineEdit[] = lineEdits(rows);
    const bad = nameOnly ? "" : editProblem(status, lines);
    if (bad) { setErr(bad); return; }
    setBusy(true); setErr("");
    const payload = moneyProjectPlan(p.id, p.token ?? "", status, lines);
    const m = await send(nameOnly ? moneyProjectName(p.id, p.token ?? "", name) : renamed ? { ...payload, name: name.trim() } as typeof payload : payload);
    setBusy(false);
    if (m) setErr(m); else { mark(key); rememberPlanStatus(p, status); }
  };
  if (waiting(key)) return <div className="card"><div className="meta" role="status">Saved. The status shows at once; the name and payments update when the desk applies the change, in about 15 minutes. If it has not changed after 30 minutes, the desk refused it because the plan had changed; open it again and redo the edit.</div>
    <div className="row"><button onClick={close}>Close</button></div></div>;
  return <>
    <label className="mp-field">Name
      <input className="ans" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} /></label>
    <label className="mp-field">Status
      <select value={status} onChange={(e) => setStatus(e.target.value)}>
        <option value="idea">Idea (shown, not counted)</option><option value="active">Active (counted)</option><option value="done">Done</option><option value="dropped">Dropped</option>
      </select></label>
    {rows.map((r, i) => isDone(r.n) ? <div className="card" key={r.n}><div className="t">{r.label}</div><div className="meta">Done · {fmtFull(p.lines.find((x) => x.n === r.n)?.paid ?? 0)} paid</div></div>
      : <div className="card mp-edit" key={r.n ?? `new-${i}`}>
      {r.n == null
        ? <input aria-label="Payment name" placeholder="Payment name" value={r.label} maxLength={60} onChange={(e) => set(i, { label: e.target.value })} />
        : <div className="t">{r.label}{r.in ? " (money in)" : ""}</div>}
      <div className="mp-three">
        {(["low", "amount", "high"] as const).map((k) => <label key={k}>{k === "amount" ? "Likely" : k === "low" ? "Low" : "High"}
          <input type="number" inputMode="decimal" min="0" value={r[k]} onChange={(e) => set(i, { [k]: e.target.value })} /></label>)}
      </div>
      <div className="mp-three mp-when">
        <label>Month<input type="month" value={r.date.slice(0, 7)} onChange={(e) => set(i, { date: joinDate(e.target.value, r.date.slice(8, 10)) })} /></label>
        <label>Day<select value={r.date.slice(8, 10)} disabled={!r.date} onChange={(e) => set(i, { date: joinDate(r.date.slice(0, 7), e.target.value) })}>
          {(r.date.length <= 7 || !p.lines.some((x) => x.n === r.n && x.date.length > 7)) && <option value="">None</option>}
          {Array.from({ length: 31 }, (_, d) => String(d + 1).padStart(2, "0")).map((d) => <option key={d} value={d}>{Number(d)}</option>)}
        </select></label>
        <label>How sure<select value={r.state} onChange={(e) => set(i, { state: e.target.value })}><option value="estimate">Estimate</option><option value="quoted">Quoted</option><option value="paid">Paid</option></select></label>
        <button type="button" onClick={() => setRows((all) => all.filter((_, j) => j !== i))}>Remove</button>
      </div>
    </div>)}
    <div className="row"><button type="button" onClick={() => setRows((r) => [...r, { label: "", date: r[r.length - 1]?.date.slice(0, 7) ?? "", amount: "", low: "", high: "", state: "estimate" }])}>Add a payment</button></div>
    {err && <p className="note bad" role="alert">{err}</p>}
    <div className="row"><button className="primary" disabled={!can || busy || !p.token} onClick={save}>{busy ? "Sending…" : "Save"}</button><button type="button" onClick={close}>Cancel</button></div>
  </>;
}
