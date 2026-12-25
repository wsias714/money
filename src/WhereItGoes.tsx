/* "Where it goes": what a bonus or LTIP pays, in order, and what is left to invest. The one list behind Plan > Outlook and
   Plan > Tax; the arithmetic is in lib/whereItGoes.ts. Read-only apart from the tick that says a tax payment was sent. */
import { useState } from "react";
import "./MoneyPlan.css";
import type { DeferralRow, MoneyFile, PlanState } from "./lib/moneyTypes.ts";
import { arrivalPicks, whereItGoes, type GoItem } from "./lib/whereItGoes.ts";
import { fmtFull, monthYear, shortDate } from "./lib/moneyFormat.ts";
import { sendSteps } from "./usePendingSteps.ts";
import type { Sender } from "./Answer.tsx";

/** The tick on a tax to-do: "Sent" when it moves money, "Done" when it is a setting to change. */
export function StepTick({ year, rows, send, can }: { year: number; rows: DeferralRow[]; send?: Sender; can?: boolean }) {
  const [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const on = rows.every((r) => !!r.sent), word = rows.some((r) => r.move) ? "Sent" : "Done", who = rows.map((r) => r.account).join(" and ");
  const tap = async () => { if (!send) return; setBusy(true); setErr(await sendSteps(year, rows, !on, send)); setBusy(false); };
  if (!send) return null;
  const note = err || (rows.some((r) => r.refused) ? "Not saved, tap again" : "");
  return <span className="mp-tickbox">
    <button className={`mp-tick${on ? " on" : ""}`} role="checkbox" aria-checked={on} disabled={!can || busy} onClick={tap} aria-label={`${who}: ${word.toLowerCase()}`}><i>{on ? "✓" : ""}</i>{word}</button>
    {note && <small className="bad" role="alert">{note}</small>}
  </span>;
}

const minus = (n: number) => (Math.round(n) === 0 ? "$0" : n < 0 ? `+${fmtFull(-n)}` : `−${fmtFull(n)}`);
const span = (x: GoItem) => { const a = monthYear(x.parts[0]?.month ?? x.month), b = monthYear(x.parts[x.parts.length - 1]?.month ?? x.month); return a === b ? a : `${a} to ${b}`; };

function Item({ x, year, send, can, paid }: { x: GoItem; year: number; send?: Sender; can?: boolean; paid?: boolean }) {
  const amount = <b className="mo-num">{paid ? fmtFull(x.amount) : minus(x.amount)}</b>;
  if (x.steps.length) {
    const sent = x.steps.every((r) => r.sent) ? x.steps[0].sent : undefined;
    return <div className="mp-go"><span>{x.label}<small className="meta block">{sent ? `sent ${shortDate(sent)}` : paid ? "paid" : monthYear(x.month)}</small></span>{amount}<StepTick year={year} rows={x.steps} send={send} can={can} /></div>;
  }
  if (x.parts.length > 1 || (x.parts.length === 1 && x.parts[0].label !== x.label)) return <details className="mp-parts">
    <summary className="mp-line"><span>{x.label}<small className="meta block">{span(x)} ›</small></span>{amount}</summary>
    {x.parts.map((p, i) => <div className="mp-part meta" key={i}><span>{p.label} · {monthYear(p.month)}</span><span className="mo-num">{minus(p.amount)}</span></div>)}
  </details>;
  return <div className="mp-line"><span>{x.label}<small className="meta block">{span(x)}{x.kind === "mine" && x.key !== "mine--1" ? " · your plan" : ""}</small></span>{amount}</div>;
}

export function WhereItGoesCard({ m, plan, send, can, trying }: { m: MoneyFile; plan: PlanState; send?: Sender; can?: boolean; trying?: boolean }) {
  const [key, setKey] = useState("now");
  const picks = arrivalPicks(m), n = Math.max(0, picks.findIndex((p) => p.key === key)), w = whereItGoes(m, plan, picks[n].key);
  const year = m.tax?.priorities?.year ?? 0, plans = w.items.filter((x) => x.kind !== "account"), accounts = w.items.filter((x) => x.kind === "account");
  const row = (x: GoItem) => <Item key={x.key} x={x} year={year} send={send} can={can} />;
  const low = monthYear(w.low.month);
  return <>
    <h2>Where it goes{trying && <small>with your what-if</small>}</h2>
    <div className="card mp-where">
      <div className="mp-pick">
        <button aria-label="The payment before" disabled={n === 0} onClick={() => setKey(picks[n - 1].key)}>‹</button>
        <span aria-live="polite"><b>{w.pick.label}</b><small className="meta block">{w.pick.net > 0 ? `${fmtFull(w.pick.net)} after tax` : "until the next payment"}</small></span>
        <button aria-label="The next payment" disabled={n === picks.length - 1} onClick={() => setKey(picks[n + 1].key)}>›</button>
      </div>
      <div className="mp-line"><span>{n === 0 ? "In checking now" : "In checking before it lands"}</span><b>{fmtFull(w.start)}</b></div>
      {w.pick.net > 0 && <div className="mp-line"><span>{w.pick.label}, after tax</span><b>+{fmtFull(w.pick.net)}</b></div>}
      <div className="mp-line"><span>Regular pay less spending<small className="meta block">to the end of {low}, bills and estimated tax included</small></span><b>{minus(-w.regular)}</b></div>
      {plans.length > 0 && <><div className="meta mp-sub">Plans and bills</div>{plans.map(row)}</>}
      {accounts.length > 0 && <><div className="meta mp-sub">Tax accounts</div>{accounts.map(row)}</>}
      <div className="mp-line mp-total"><span>Left at the lowest point, {low}</span><b className={w.short > 0 ? "bad" : ""}>{fmtFull(w.low.cash)}</b></div>
      {w.short > 0
        ? <div className="mp-line"><span className="bad">Short of your {fmtFull(m.floor)} floor by</span><b className="bad">{fmtFull(w.short)}</b></div>
        : <div className="mp-line"><span>Stays in checking<small className="meta block">up to your {fmtFull(m.ceiling)} ceiling</small></span><b>{minus(w.keep)}</b></div>}
      {w.held > 0.5 && <div className="mp-line"><span>Held for {monthYear(w.heldFor)}<small className="meta block">cash gets lower then</small></span><b>{minus(w.held)}</b></div>}
      <div className="mp-line mp-total"><span>Safe to invest</span><b className={w.safe >= 1 ? "ok" : ""}>{fmtFull(w.safe)}</b></div>
      {w.later.length > 0 && <div className="meta">After {low}, paid from regular pay: {w.later.map((x) => `${x.label} ${fmtFull(x.amount)}`).join(", ")}.</div>}
      {w.expected > 0 && <div className="meta">{fmtFull(w.expected)} may come in from projects. Not counted until it does.</div>}
      {w.paid.length > 0 && <><div className="meta mp-sub">Already paid, not taken off again</div>{w.paid.map((x) => <Item key={x.key} x={x} year={year} send={send} can={can} paid />)}</>}
    </div>
  </>;
}
