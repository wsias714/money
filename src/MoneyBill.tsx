import { useState } from "react";
import type { Sender } from "./Answer.tsx";
import { moneyBill, type BillCadence } from "./lib/inbox.ts";

const EVERY: [BillCadence, string][] = [["monthly", "Every month"], ["quarterly", "Every 3 months"], ["semiannual", "Twice a year"], ["yearly", "Once a year"]];

/** Say that one charge is a bill and how often it repeats, so it is listed under Bills without waiting to see it twice. */
export function BillMark({ id, marked, send, can, onSaved }: { id: string; marked?: string; send: Sender; can: boolean; onSaved?: () => void }) {
  const [every, setEvery] = useState<BillCadence>("yearly");
  const [sent, setSent] = useState<string | null>(null);   // what this screen last sent, until the desk's answer arrives
  const [err, setErr] = useState("");
  const now = sent ?? marked ?? "";
  const go = async (cadence: BillCadence | "") => {
    const message = await send(moneyBill(id, cadence));
    setErr(message);
    if (message) return;
    setSent(cadence);
    if (cadence) onSaved?.();
  };
  return <div className="mo-bill">
    {now
      ? <div className="row"><span className="meta">Marked as a bill, {EVERY.find(([k]) => k === now)?.[1].toLowerCase()}.</span><button disabled={!can} onClick={() => void go("")}>Not a bill</button></div>
      : <div className="row"><select className="ans" aria-label="How often this bill repeats" value={every} onChange={(e) => setEvery(e.target.value as BillCadence)}>
          {EVERY.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
        </select><button disabled={!can} onClick={() => void go(every)}>Save as bill</button></div>}
    {sent != null && <div className="meta ok" role="status">Saved. The Bills list updates within about 15 minutes of the desk getting it.</div>}
    {err && <div className="meta err">{err}</div>}
  </div>;
}
