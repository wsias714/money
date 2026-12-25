/* Plan > Tax, the year-end priority list (Wade 12-24): which account needs what, where the cash comes from, and the last day
   for each. The desk writes the list; this only draws it. Tap a row for the steps. */
import { useState } from "react";
import "./MoneyPlan.css";
import type { DeferralList, DeferralRow, MoneyFile, PlanState } from "./lib/moneyTypes.ts";
import { cashLeft, daysLeft, dueWords, groups, lowPoint } from "./lib/deferrals.ts";
import { simulate } from "./lib/moneyEngine.ts";
import { fmtFull, localDay, shortDate } from "./lib/moneyFormat.ts";
import { Sheet } from "./Chrome.tsx";
import { Bar } from "./MoneyOverview.tsx";

/** "Feb 2027": the short "Feb 27" reads as a day of the month here. */
const monthName = (ym: string) => new Date(+ym.slice(0, 4), +ym.slice(5, 7) - 1, 1).toLocaleDateString("en-US", { month: "short", year: "numeric" });
const STATE: Record<DeferralRow["state"], [string, string]> = { do: ["warn", "Do this"], optional: ["info", "Your call"], later: ["info", "Can wait"], done: ["ok", "Done"] };

export default function MoneyDeferrals({ list, m, plan }: { list: DeferralList; m: MoneyFile; plan: PlanState }) {
  const [open, setOpen] = useState<DeferralRow | null>(null);
  const today = localDay(), g = groups(list), c = list.cash, low = lowPoint(simulate(m, plan));
  const rank = new Map(g.open.flatMap(([, r]) => r).map((r, i) => [r.id, i + 1]));
  const row = (r: DeferralRow) => <button className="mo-step tap" key={r.id} onClick={() => setOpen(r)} aria-label={`${r.account}, ${STATE[r.state][1]}. Open`}>
    <div className="mo-split"><b>{rank.has(r.id) ? `${rank.get(r.id)}. ` : ""}{r.account}</b><span className={`chip ${STATE[r.state][0]}`}>{STATE[r.state][1]}</span></div>
    {r.limit != null && r.already != null && <>
      <Bar value={r.already} max={r.limit} tone={r.state === "done" ? "ok" : ""} label={`${fmtFull(r.already)} of ${fmtFull(r.limit)}`} />
      <div className="mo-split meta"><span>{fmtFull(r.already)} of {fmtFull(r.limit)} in</span><span>{r.remaining ? `${fmtFull(r.remaining)} ${r.state === "done" ? "to come" : "room"}` : "full"}</span></div>
    </>}
    {r.state === "done" && r.due_note && <div className="meta mp-move">{r.due_note}</div>}
    {r.state !== "done" && r.from && <div className="mp-move">{r.move != null && r.move > 0 && <b className="mo-num">{fmtFull(r.move)} </b>}{r.from}</div>}
  </button>;
  const lines = (title: string, items: { label: string; amount: number }[], sign: string) => items.length > 0 && <>
    <div className="meta mp-sub">{title}</div>
    {items.map((x) => <div className="mp-line" key={x.label}><span>{x.label}</span><b>{sign}{fmtFull(x.amount)}</b></div>)}
  </>;
  return <>
    <h2>Year-end priorities<small>as of {shortDate(list.as_of)}</small></h2>
    {list.note && <p className="note">{list.note}</p>}
    {g.open.map(([due, rows]) => { const n = daysLeft(due, today); return <div key={due}>
      <div className="mp-due"><b>By {shortDate(due)}{due.slice(0, 4) === String(list.year) ? "" : `, ${due.slice(0, 4)}`}</b>
        <span className={`chip ${n <= 7 ? "bad" : n <= 30 ? "warn" : "info"}`}>{dueWords(due, today)}</span></div>
      <div className="card flush">{rows.map(row)}</div>
    </div>; })}
    {c && <>
      <h2>Where the cash goes</h2>
      <div className="card">
        {lines("Cash in hand", c.have, "")}
        {lines("Held back", c.hold, "−")}
        {lines("Goes out, in order", c.put, "−")}
        <div className="mp-line mp-total"><span>Left over<small className="meta block">before card bills and the mortgage, which paychecks cover</small></span><b className={cashLeft(c) < 0 ? "bad" : "ok"}>{fmtFull(cashLeft(c))}</b></div>
        {low && <div className="mp-line"><span>Lowest your cash gets<small className="meta block">{monthName(low.month)}, with pay, spending and every plan · floor {fmtFull(m.floor)}</small></span><b className={low.cash < m.floor ? "bad" : "ok"}>{fmtFull(low.cash)}</b></div>}
      </div>
    </>}
    {g.done.length > 0 && <>
      <h2>Done</h2>
      <div className="card flush">{g.done.map(row)}</div>
    </>}
    {open && <Sheet title={open.account} onClose={() => setOpen(null)}>
      <div className="card flush">
        <div className="mo-row"><span className="t">Last day</span><span className="mo-num">{shortDate(open.due)}, {open.due.slice(0, 4)}</span></div>
        {open.due_note && <div className="meta">{open.due_note}</div>}
        {open.limit != null && <div className="mo-row"><span className="t">Limit</span><span className="mo-num">{fmtFull(open.limit)}</span></div>}
        {open.already != null && <div className="mo-row"><span className="t">Already in</span><span className="mo-num">{fmtFull(open.already)}</span></div>}
        {open.remaining != null && <div className="mo-row"><span className="t">Room left</span><b className="mo-num">{fmtFull(open.remaining)}</b></div>}
        {open.move != null && <div className="mo-row"><span className="t">Move</span><b className="mo-num">{fmtFull(open.move)}</b></div>}
        {open.from && <div className="meta">{open.from}</div>}
      </div>
      {open.action && <><h2>What to do</h2><p className="note">{open.action}</p></>}
      {open.worth && <><h2>Why</h2><p className="note">{open.worth}</p></>}
      {open.unsure && <><h2>Not confirmed</h2><p className="note">{open.unsure}</p></>}
    </Sheet>}
  </>;
}
