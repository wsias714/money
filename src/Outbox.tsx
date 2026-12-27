/** Speaks up only when an edit is still waiting for signal or the desk could not take it. */
import { useState } from "react";
import { Sheet } from "./Chrome.tsx";
import { describe, outState, type OutItem } from "./lib/outbox.ts";
import { dismiss, flush, loginProblem, useOutbox } from "./outboxStore.ts";

export function OutboxNote({ name, project, open }: { name: (txn: string) => string; project: (key: string) => string; open: (txn: string) => void }) {
  const items = useOutbox(), [show, setShow] = useState(false);
  const here = items.filter((x) => outState(x) === "here"), failed = items.filter((x) => outState(x) === "failed");
  if (!here.length && !failed.length) return null;
  const word = (x: OutItem) => ({ here: "Saved here, waiting to send", sent: "Sent to the desk", done: "Saved", failed: x.failed === "silent" ? "No answer from the desk in 4 days. Check it, and make it again if it is missing." : x.failed === "old" ? "Waited over 3 days, so it was not sent. Make it again." : "The desk could not apply it. Make it again." })[outState(x)];
  return <>
    <button className={`status outbox${failed.length ? " err" : ""}`} onClick={() => setShow(true)}>
      {failed.length ? `${failed.length} ${failed.length === 1 ? "change" : "changes"} did not go through ›` : `${here.length} ${here.length === 1 ? "change" : "changes"} saved here, waiting to send ›`}
    </button>
    {here.length > 0 && loginProblem && <div className="status err">{loginProblem}</div>}
    {show && <Sheet title="Recent changes" onClose={() => setShow(false)}>
      <div className="card flush">{[...items].reverse().map((x) => <div className="mo-row" key={x.p.id}>
        <span className="mo-who"><span className="t">{describe(x.p, name, project)}</span><span className="meta">{word(x)}</span></span>
        {outState(x) === "failed" && <span className="row">
          {"txn" in x.p && <button onClick={() => { const txn = (x.p as { txn: string }).txn; dismiss(x.p.id); setShow(false); open(txn); }}>Open</button>}
          <button onClick={() => dismiss(x.p.id)}>Dismiss</button></span>}
      </div>)}</div>
      {here.length > 0 && <button className="btn" onClick={() => void flush()}>Send now</button>}
    </Sheet>}
  </>;
}
