/* What is still to pay on a project and what is done, each payment with the charge that paid it. The desk matches charges by amount and
   name; a tap here says otherwise, or says which charge it was. Nothing is changed on the phone: the desk applies it and sends a new file. */
import { useState } from "react";
import { useSent, type Sender } from "./Answer.tsx";
import { useDesk } from "./useDesk.ts";
import { moneyPlanPaid } from "./lib/inbox.ts";
import { candidates, isDone } from "./lib/planPay.ts";
import { shopName } from "./lib/shopName.ts";
import { fmtFull, monthYear, shortDate } from "./lib/moneyFormat.ts";
import type { PlanCharge, ProjectLine, ProjectPlan } from "./lib/moneyTypes.ts";

const when = (d: string) => (d.length > 7 ? shortDate(d) : monthYear(d));
type Act = (line: ProjectLine | null, txn: string | undefined, done: boolean) => void;

/** Who a charge paid, as the charge lists name it. */
const who = (c: PlanCharge) => { const s = shopName(c.v); return s.via ? `${s.name} · via ${s.via}` : s.name; };

/** How a charge came to be on a payment, when nobody said so on the phone. */
const how = (c: PlanCharge) => (c.haiku ? " · matched by Haiku" : c.auto ? " · matched by the desk" : "");

const Row = ({ title, meta, amount, open, onClick }: { title: string; meta: string; amount: number; open?: boolean; onClick?: () => void }) => {
  const body = <span className="mo-split"><span className="mo-who"><span className="t">{title}</span><span className="meta">{meta}</span></span><b className="mo-num">{fmtFull(amount)}{onClick ? (open ? " ⌄" : " ›") : ""}</b></span>;
  return onClick ? <button type="button" className="mo-row tap" aria-expanded={open} onClick={onClick}>{body}</button> : <div className="mo-row">{body}</div>;
};

/** The charges that could have paid this line, nearest in amount first, with a search for the rest. Picking one asks if it was all of it. */
function Pick({ plan, line, act }: { plan: ProjectPlan; line: ProjectLine; act: Act }) {
  const file = useDesk()?.file;
  const [q, setQ] = useState(""), [chosen, setChosen] = useState<PlanCharge | null>(null);
  if (chosen) return <div className="pp-open">
    <div>{who(chosen)} · {shortDate(chosen.d)} · {fmtFull(chosen.a)}</div>
    <div className="row"><button type="button" className="primary" onClick={() => act(line, chosen.i, true)}>That paid it</button>
      <button type="button" onClick={() => act(line, chosen.i, false)}>Part of it, more to come</button>
      <button type="button" onClick={() => setChosen(null)}>Back</button></div>
  </div>;
  const list = candidates(plan, line, file?.spend.charges ?? [], q, file?.data_through ?? line.date.slice(0, 10));
  return <div className="pp-open">
    <div>Which charge paid this?</div>
    <input className="ans" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name or amount" aria-label="Search charges" />
    {list.map((c) => <Row key={c.i} title={who(c)} meta={shortDate(c.d)} amount={c.a} onClick={() => setChosen(c)} />)}
    {!list.length && <div>No charge found. A card or bank charge shows here after the desk's next bank pull.</div>}
    <div className="row"><button type="button" onClick={() => act(line, undefined, true)}>Done, with no charge to show</button></div>
  </div>;
}

export default function PlanPayments({ plan, send, can }: { plan: ProjectPlan; send: Sender; can: boolean }) {
  const takes = useDesk()?.accepts?.includes("money_plan_paid") ?? false;
  const [open, setOpen] = useState(""), [err, setErr] = useState("");
  const { waiting, mark } = useSent();
  const key = (id: string) => `paid:${plan.id}:${plan.token}:${id}`;
  const act = (id: string): Act => async (line, txn, done) => {
    setErr("");
    const m = await send(moneyPlanPaid(plan.id, line && { n: line.n!, label: line.label }, txn, done));
    if (m) setErr(m); else { mark(key(id)); setOpen(""); }
  };
  const out = plan.lines.filter((x) => !x.in && x.n != null);
  const todo = out.filter((x) => !isDone(x)), done = out.filter(isDone), other = plan.other ?? [];
  const tap = (id: string) => (takes && can ? () => setOpen((v) => (v === id ? "" : id)) : undefined);
  const SENT = <div className="pp-open ok" role="status">Sent. The desk applies it in about 15 minutes.</div>;
  return <>
    {todo.length > 0 && <><h2>Still to pay<small>{takes ? "tap one when it is paid" : ""}</small></h2><div className="card flush">
      {todo.map((x) => { const id = `l${x.n}`, paid = x.paid ?? 0; return <div key={id}>
        <Row title={x.label} amount={x.remaining} open={open === id} onClick={tap(id)}
          meta={`${when(x.date)}${x.late ? " · late" : ""}${paid > 0 ? ` · ${fmtFull(paid)} paid so far` : ""}${x.remaining <= 0 && x.high ? ` · only if needed, up to ${fmtFull(x.high)}` : ""}`} />
        {waiting(key(id)) ? SENT : open === id && <>
          {(x.by ?? []).map((c) => <div className="pp-open row" key={c.i}><span>{who(c)} · {shortDate(c.d)} · {fmtFull(c.a)}{how(c)}</span><button type="button" onClick={() => act(id)(null, c.i, false)}>Not this one</button></div>)}
          <Pick plan={plan} line={x} act={act(id)} /></>}
      </div>; })}
    </div></>}
    {done.length > 0 && <><h2>Done<small>{fmtFull(done.reduce((s, x) => s + (x.paid ?? x.amount), 0))}</small></h2><div className="card flush">
      {done.map((x) => { const id = `l${x.n}`, by = x.by ?? []; return <div key={id}>
        <Row title={x.label} amount={x.paid ?? x.amount} open={open === id} onClick={tap(id)}
          meta={by.length ? by.map((c) => `${who(c)}, ${shortDate(c.d)}`).join(" · ") : "no charge attached"} />
        {waiting(key(id)) ? SENT : open === id && <div className="pp-open">
          {x.amount !== (x.paid ?? x.amount) && <div>Planned {fmtFull(x.amount)}.</div>}
          {by.map((c) => <div className="row" key={c.i}><span>{who(c)} · {fmtFull(c.a)}{how(c)}</span><button type="button" onClick={() => act(id)(null, c.i, false)}>Not this one</button></div>)}
          <div className="row"><button type="button" onClick={() => act(id)(x, undefined, false)}>Not finished yet</button></div>
        </div>}
      </div>; })}
    </div></>}
    {other.length > 0 && <><h2>Other costs<small>not a planned payment</small></h2><div className="card flush">
      {other.map((c) => { const id = `o${c.i}`; return <div key={id}>
        <Row title={who(c)} meta={shortDate(c.d)} amount={c.a} open={open === id} onClick={tap(id)} />
        {waiting(key(id)) ? SENT : open === id && <div className="pp-open"><div>Which payment was this?</div>
          {todo.map((x) => <div className="row" key={x.n}><span>{x.label}</span>
            <button type="button" onClick={() => act(id)(x, c.i, true)}>Paid it</button><button type="button" onClick={() => act(id)(x, c.i, false)}>Part of it</button></div>)}
        </div>}
      </div>; })}
      <div className="meta p">These come out of the contingency first{plan.extra ? `; ${fmtFull(plan.extra)} is on top of the plan` : ""}.</div>
    </div></>}
    {err && <p className="note bad" role="alert">{err}</p>}
  </>;
}
