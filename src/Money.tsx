/* Money: a tabbed shell. Overview, Spending and Plan read money.json (its own file in the app folder);
   Activity is the snapshot's what-changed / recent rows with recategorize and undo. The data and the plan edits
   live in useMoneyData, so the Money app's Settings sheet can edit the same plan. */
import { useState } from "react";
import type { Money } from "./lib/snapshot.ts";
import type { Sender } from "./Answer.tsx";
import type { MoneyData } from "./lib/useMoneyData.ts";
import { MoneyOverview } from "./MoneyOverview.tsx";
import { MoneySpending } from "./MoneySpending.tsx";
import MoneyPlan from "./MoneyPlan.tsx";
import MoneyActivity from "./MoneyActivity.tsx";

type Sub = "overview" | "spending" | "plan" | "activity";
const SUBS: [Sub, string][] = [["overview", "Overview"], ["spending", "Spending"], ["plan", "Plan"], ["activity", "Activity"]];

const savedSub = (): Sub => {
  try {
    const s = localStorage.getItem("bm-money-tab");
    return SUBS.some(([k]) => k === s) ? (s as Sub) : "overview";
  } catch { return "overview"; }
};

/** The four Money screens over data the caller holds (the Money app holds them). */
export function MoneyScreens({ d, data, send, can }: { d: MoneyData; data?: Money; send: Sender; can: boolean }) {
  const [sub, setSub] = useState<Sub>(savedSub);
  const pick = (s: Sub) => { setSub(s); try { localStorage.setItem("bm-money-tab", s); } catch { /* ignore */ } };
  const { file, view, plan, draft, status, offline, error } = d;

  return <>
    <nav className="mo-seg mo-tabs" role="tablist" aria-label="Money sections">
      {SUBS.map(([k, label]) => <button key={k} role="tab" aria-selected={sub === k} className={sub === k ? "on" : ""} onClick={() => pick(k)}>{label}</button>)}
    </nav>
    {sub === "activity" ? <MoneyActivity data={data} send={send} can={can} /> : !file || !view ? <div className="empty">{error || "Loading Money…"}</div> : <>
      <div className="stats">{offline ? "Offline copy · " : ""}Data through {file.data_through} · built {file.built_at.slice(0, 16).replace("T", " ")}</div>
      {error && <div className="meta err">{error}</div>}
      {sub === "overview" && <MoneyOverview m={view} offline={offline} />}
      {sub === "spending" && <MoneySpending m={view} />}
      {sub === "plan" && plan && <>
        <MoneyPlan m={file} plan={plan} setPlan={d.setPlan} />
        <div className="card mp-send">
          <div className="meta" role="status">{status || (draft ? "Edits held here, not sent yet." : "Plan is in sync with the desk.")}</div>
          {draft && <div className="row">
            <button className="primary" disabled={!can} onClick={d.sendNow} aria-label="Send plan edits now">Send now</button>
            <button onClick={d.discard} aria-label="Discard plan edits on this phone">Discard my edits</button>
          </div>}
        </div>
      </>}
    </>}
  </>;
}
