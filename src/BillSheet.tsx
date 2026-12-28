/** One repeating bill: what it is, its charges, and saying it is cancelled so the desk stops expecting it. */
import { useState } from "react";
import { Sheet, type Go } from "./Chrome.tsx";
import { ChargeLine } from "./SpendDrill.tsx";
import { useDesk } from "./useDesk.ts";
import { moneyBillStop } from "./lib/inbox.ts";
import { fmtFull, shortDate } from "./lib/moneyFormat.ts";
import type { MoneyFile } from "./lib/moneyTypes.ts";

const EVERY: Record<string, string> = { weekly: "every week", biweekly: "every two weeks", monthly: "every month", quarterly: "every three months", semiannual: "twice a year", yearly: "once a year" };
const SHOWN = 6;

export default function BillSheet({ m, name, cadence, go, close }: { m: MoneyFile; name: string; cadence: string; go?: (g: Go) => void; close: () => void }) {
  const desk = useDesk();
  const [sure, setSure] = useState(false), [msg, setMsg] = useState("");
  const find = (list: MoneyFile["recurring"]) => (list ?? []).find((b) => b.name === name && b.cadence === cadence);
  const live = find(m.recurring), bill = live ?? find(m.recurring_stopped);
  if (!bill) return null;
  const takes = !!desk?.accepts?.includes("money_bill_stop");
  const say = async (stopped: boolean) => {
    const err = await desk!.send(moneyBillStop(bill.name, bill.amount, stopped));
    setMsg(err); setSure(false);
  };
  const vendor = bill.vendor ?? bill.name;
  const charges = (m.spend.charges ?? []).filter((c) => c.v === vendor).sort((a, b) => b.d.localeCompare(a.d));
  return <Sheet title={bill.name} onClose={close}>
    <div className="card">
      <div className="mo-split"><span>{bill.varies ? "Usually about" : "Each time"}</span><b className="mo-num">{fmtFull(bill.amount)}</b></div>
      <div className="mo-split"><span>How often</span><span>{EVERY[bill.cadence] ?? bill.cadence}</span></div>
      <div className="mo-split"><span>Last charged</span><span>{shortDate(bill.last)}</span></div>
      {live && !bill.cancelled && <div className="mo-split"><span>Next expected</span><span>{shortDate(bill.next)}</span></div>}
    </div>
    {bill.cancelled && <p className="note">You said this was cancelled on {shortDate(bill.cancelled)}. It is not expected any more; a new charge would bring it back here, marked.</p>}
    {bill.after_cancel && <p className="note bad">It charged again after you said it was cancelled. Worth checking with them.</p>}
    {takes && desk && <>
      {(bill.cancelled || bill.after_cancel) && <button className="wide" disabled={!desk.can} onClick={() => void say(false)}>It is still on</button>}
      {!bill.cancelled && (sure
        ? <div className="row"><button className="danger" disabled={!desk.can} onClick={() => void say(true)}>Yes, it is cancelled</button><button onClick={() => setSure(false)}>Not yet</button></div>
        : <button className="wide" disabled={!desk.can} onClick={() => setSure(true)}>{bill.after_cancel ? "Cancelled it again" : "Cancelled: stop expecting it"}</button>)}
      {!bill.cancelled && sure && <div className="meta">This only tells the desk. It does not cancel anything with {bill.name}.</div>}
    </>}
    {msg && <div className="meta err">{msg}</div>}
    <h2>Charges<small>{charges.length || bill.n || ""}</small></h2>
    <div className="card flush">{charges.length ? charges.slice(0, SHOWN).map((c, i) => <ChargeLine key={c.i ?? `${c.d}-${i}`} c={c} />) : <div className="meta p">No charges listed for it.</div>}</div>
    {go && charges.length > 0 && <button className="btn" onClick={() => { close(); go({ tab: "spending", vendor }); }}>Every charge ›</button>}
  </Sheet>;
}
