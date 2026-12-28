/** Spending > Bills, by date: what is about to leave the account, what has this month, and what looks wrong. Kind is a filter. */
import { useState } from "react";
import type { Go } from "./Chrome.tsx";
import { Fold } from "./Fold.tsx";
import Calendar from "./Calendar.tsx";
import BillSheet from "./BillSheet.tsx";
import type { MoneyFile } from "./lib/moneyTypes.ts";
import { billsByDate, type DueRow, type Slot } from "./lib/billDates.ts";
import { fmtFull, fmtK, localDay, shortDate } from "./lib/moneyFormat.ts";

const SLOTS: [Slot, string][] = [["missing", "Expected, not seen"], ["week", "Next 7 days"], ["month", "Later this month"], ["next", "Next month"], ["later", "After that"]];

export default function MoneyBills({ file, go }: { file: MoneyFile; go?: (g: Go) => void }) {
  const [kind, setKind] = useState<string | null>(null);
  const [open, setOpen] = useState<{ name: string; cadence: string } | null>(null);
  const today = localDay(), { due, paid, leftThisMonth } = billsByDate(file, today);
  const kinds = [...new Set(due.map((d) => d.kind))];
  const of = <T extends { kind: string }>(rows: T[]) => (kind ? rows.filter((r) => r.kind === kind) : rows);
  const hasPage = (vendor?: string) => !!vendor && !!go && (file.spend.charges ?? []).some((c) => c.v === vendor);   // the vendor page exists when the charges list has this name
  // a repeating bill opens its own sheet, where it can be said to be cancelled; anything else opens the store's charges
  const known = [...(file.recurring ?? []), ...(file.recurring_stopped ?? [])];
  const Line = ({ r, meta, mark }: { r: { name: string; amount: number; vendor?: string }; meta: string; mark?: string }) => {
    const bill = known.find((b) => b.name === r.name);
    const body = <span className="mo-split"><span className="mo-who"><span className="t">{r.name}</span><span className="meta">{meta}{bill?.after_cancel ? " · charged after you cancelled" : ""}</span></span>
      <span className="mo-num">{fmtFull(r.amount)}{mark && <small className="soon"> {mark}</small>} ›</span></span>;
    if (bill) return <button className="mo-row tap" onClick={() => setOpen({ name: bill.name, cadence: bill.cadence })}>{body}</button>;
    return hasPage(r.vendor) ? <button className="mo-row tap" onClick={() => go!({ tab: "spending", vendor: r.vendor })} aria-label={`${r.name}: every charge`}>{body}</button> : <div className="mo-row">{body}</div>;
  };
  if (!due.length && !paid.length) return <div className="empty">No bills found yet.</div>;
  const month = new Date(`${today}T00:00:00`).toLocaleDateString("en-US", { month: "long" });
  const all = file.recurring ?? [], stopped = file.recurring_stopped ?? [];
  return <>
    <Calendar m={file} go={go} />
    {open && <BillSheet m={file} name={open.name} cadence={open.cadence} go={go} close={() => setOpen(null)} />}
    <div className="card"><b className="mo-rate">{fmtFull(leftThisMonth)}</b><span className="meta block">still to leave in {month}. All bills run about {fmtK(all.reduce((s, b) => s + b.per_month, 0))} a month.</span></div>
    {kinds.length > 1 && <div className="chips" role="group" aria-label="Filter by kind">
      {[null, ...kinds].map((k) => <button key={k ?? "all"} className="chip" aria-pressed={kind === k} onClick={() => setKind(k)}>{k ? k[0].toUpperCase() + k.slice(1) : "All"}</button>)}
    </div>}
    {SLOTS.map(([slot, title]) => {
      const rows: DueRow[] = of(due).filter((d) => d.slot === slot);
      if (!rows.length) return null;
      const list = <div className="card flush">{rows.map((r) => <Line key={r.key} r={r} meta={slot === "missing" ? `expected ${shortDate(r.date)}` : r.date < today ? `${shortDate(r.date)} · not posted yet` : shortDate(r.date)} mark={slot === "missing" ? "?" : undefined} />)}</div>;
      return slot === "later" ? <Fold key={slot} title={title} sub={`${rows.length} more`}>{list}</Fold> : <div key={slot}><h2>{title}<small>{fmtK(rows.reduce((s, r) => s + r.amount, 0))}</small></h2>{list}</div>;
    })}
    {of(paid).length > 0 && <Fold title={`Paid in ${month}`} sub={`${of(paid).length} seen at the bank${of(paid).some((p) => p.higher) ? ", one or more higher than usual" : ""}`} open={of(paid).some((p) => p.higher)}>
      <div className="card flush">{of(paid).map((r) => <Line key={r.key} r={r} meta={`✓ ${shortDate(r.date)}${r.higher ? ` · ${fmtFull(r.higher)} more than usual` : ""}`} mark={r.higher ? "higher" : undefined} />)}</div></Fold>}
    {stopped.length > 0 && <Fold title="Recently stopped" sub={`${stopped.length} cancelled or not seen`}>
      <div className="card flush">{of(stopped.map((b) => ({ ...b, kind: b.kind ?? "Other" }))).map((b) => <Line key={`${b.name}-${b.cadence}`} r={{ name: b.name, amount: b.amount, vendor: b.vendor ?? b.name }} meta={b.cancelled ? `cancelled ${shortDate(b.cancelled)}` : `last charged ${shortDate(b.last)}`} />)}</div>
      <p className="note">Not counted above. If one ended on purpose there is nothing to do; if it should still be billing, check the account or policy.</p></Fold>}
  </>;
}
