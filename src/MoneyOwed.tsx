/** Money coming back on a charge: say what, tap how long; the desk closes it when the deposit lands. */
import { useState } from "react";
import type { Sender } from "./Answer.tsx";
import { moneyOwed } from "./lib/inbox.ts";
import { inDays, isLate, WAITS, WHATS, type Owed, type OwedWhat } from "./lib/owed.ts";
import { fmtFull, localDay, shortDate } from "./lib/moneyFormat.ts";

const WORD: Record<string, string> = { refund: "Refund", reimbursement: "Reimbursement", insurance: "Insurance" };

export const owedLine = (o: Owed, today: string): string =>
  o.got ? `${fmtFull(o.amount)} arrived ${shortDate(o.got)}${o.from ? ` · ${o.from}` : ""}` : `${WORD[o.what] ?? o.what} of ${fmtFull(o.amount)} ${isLate(o, today) ? "was due" : "by"} ${shortDate(o.by)}`;

export function OwedMark({ id, spent, owed, send, can }: { id: string; spent: number; owed?: Owed; send: Sender; can: boolean }) {
  const [what, setWhat] = useState<OwedWhat | null>(null), [amount, setAmount] = useState(spent.toFixed(2)), [err, setErr] = useState("");
  const today = localDay(), n = Number(amount);
  const run = async (p: Parameters<Sender>[0]) => { const m = await send(p); setErr(m); if (!m) setWhat(null); };
  return <div className="mo-owed">
    {owed ? <>
      <div className={`meta${owed.got ? " ok" : isLate(owed, today) ? " soon" : ""}`}>{owedLine(owed, today)}{isLate(owed, today) ? " · late" : ""}</div>
      <div className="row">
        {owed.got
          ? <button disabled={!can} onClick={() => void run(moneyOwed(id, owed.what as OwedWhat, owed.amount, owed.by))}>That wasn't it</button>
          : <button disabled={!can} onClick={() => void run(moneyOwed(id, "received"))}>It arrived</button>}
        <button disabled={!can} onClick={() => void run(moneyOwed(id, ""))}>{owed.got ? "Clear" : "Not expecting it"}</button>
      </div>
    </> : <>
      <div className="pj-chips" role="group" aria-label="What is coming back">{WHATS.map((w) => <button key={w} aria-pressed={what === w} disabled={!can} onClick={() => setWhat(what === w ? null : w)}>{WORD[w]}</button>)}</div>
      {what && <>
        <label className="field">How much<input className="ans" type="number" inputMode="decimal" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
        <div className="meta">Expect it within</div>
        <div className="pj-chips" role="group" aria-label="Expect it within">{WAITS.map(([days, label]) => <button key={days} disabled={!can || !(n > 0)} onClick={() => void run(moneyOwed(id, what, n, inDays(today, days)))}>{label}</button>)}</div>
      </>}
    </>}
    {err && <div className="meta err">{err}</div>}
  </div>;
}
