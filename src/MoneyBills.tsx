/** Spending > Bills: what repeats, by kind, what has stopped, and what is coming. */
import { useState } from "react";
import type { Go } from "./Chrome.tsx";
import type { Bill, MoneyFile } from "./lib/moneyTypes.ts";
import { fmtK, shortDate } from "./lib/moneyFormat.ts";

export default function MoneyBills({ file, bills, go }: { file: MoneyFile; bills?: Bill[]; go?: (g: Go) => void }) {
  const [kind, setKind] = useState<string | null>(null);   // the kind filter (null: all)
  return <>
      {(file?.recurring?.length ?? 0) > 0 && (() => {
        const all = file!.recurring!, kinds = file!.recurring_kinds ?? [];
        const shown = kind ? all.filter((b) => (b.kind ?? "Other") === kind) : all;
        const month = shown.reduce((s, b) => s + b.per_month, 0);
        const cadence: Record<string, string> = { weekly: "weekly", biweekly: "every 2 weeks", monthly: "monthly", quarterly: "quarterly", semiannual: "twice a year", yearly: "yearly" };
        const hasPage = (b: { name: string; vendor?: string }) => go && (file!.spend.charges ?? []).some((c) => c.v === (b.vendor ?? b.name));   // the vendor page exists when the charges list has this name
        return <>
          {kinds.length > 1 && <>
            <h2>By kind<small>tap one to filter</small></h2>
            <div className="card flush">{kinds.map((k) => <button className="mo-row tap" key={k.kind} aria-pressed={kind === k.kind} onClick={() => setKind(kind === k.kind ? null : k.kind)}><span className="mo-split">
              <span><span className="t">{kind === k.kind ? "✓ " : ""}{k.kind}</span><span className="meta"> · {k.count} {k.count === 1 ? "bill" : "bills"}</span></span>
              <span className="mo-num">{fmtK(k.per_month)}<small> /mo</small></span></span></button>)}</div>
          </>}
          <h2>{kind ?? "Recurring"}<small>{shown.length} {shown.length === 1 ? "bill" : "bills"} · about {fmtK(month)} a month, {fmtK(month * 12)} a year</small></h2>
          <div className="card flush">{shown.map((b) => {
            const body = <span className="mo-split"><span><span className="t">{b.name}</span><span className="meta"> · {cadence[b.cadence] ?? b.cadence}{b.varies ? `, averages ${fmtK(b.avg ?? b.amount)}` : ""} · next {shortDate(b.next)}</span>
              {b.kind && kind == null && <span className="chip info">{b.kind}</span>}</span>
              <span className="mo-num">{fmtK(b.amount)}{b.cadence !== "monthly" && <small> {fmtK(b.per_month)}/mo</small>}</span></span>;
            return hasPage(b) ? <button className="mo-row tap" key={`${b.name}-${b.cadence}`} onClick={() => go!({ tab: "spending", vendor: b.vendor ?? b.name })} aria-label={`${b.name}: every charge`}>{body}</button>
              : <div className="mo-row" key={`${b.name}-${b.cadence}`}>{body}</div>;
          })}</div>
          {(file!.recurring_stopped?.length ?? 0) > 0 && <>
            <h2>Recently stopped<small>{file!.recurring_stopped!.length} {file!.recurring_stopped!.length === 1 ? "bill" : "bills"} that missed {file!.recurring_stopped!.length === 1 ? "its" : "their"} date</small></h2>
            <div className="card flush">{file!.recurring_stopped!.map((b) => {
              const key = `stopped-${b.name}-${b.cadence}`;
              const body = <span className="mo-split"><span><span className="t">{b.name}</span><span className="meta"> · {cadence[b.cadence] ?? b.cadence} · last charged {shortDate(b.last)}</span>
                {b.kind && <span className="chip info">{b.kind}</span>}</span>
                <span className="mo-num">{fmtK(b.amount)}</span></span>;
              return hasPage(b) ? <button className="mo-row tap" key={key} onClick={() => go!({ tab: "spending", vendor: b.vendor ?? b.name })} aria-label={`${b.name}: every charge`}>{body}</button> : <div className="mo-row" key={key}>{body}</div>;
            })}</div>
            <p className="note">Not counted in the monthly total above. If one ended on purpose there is nothing to do; if it should still be billing, check the account or policy.</p>
          </>}
          <p className="note">Found from your bank history: bills, subscriptions, insurance, utilities and memberships that repeat. These are autopay, so nothing here tracks payment. A bill that varies (a utility, the phone, a pay-per-mile policy) shows its 12-month average.</p>
        </>;
      })()}
      {bills?.length ? <><h2>Coming up</h2><div className="card flush">{bills.map((b, i) => <div className="mo-row" key={`${b.date}-${b.name}-${i}`}>
        <span><span className="t">{b.name}</span><span className="meta"> · {shortDate(b.date)} · {b.kind}</span></span>
        <span className="mo-num">{fmtK(b.amount)}</span>
      </div>)}</div></> : !file?.recurring?.length ? <div className="empty">No bills found yet.</div> : null}
  </>;
}
