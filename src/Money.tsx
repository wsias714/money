/* Money: a tabbed shell. Overview, Spending and Plan read money.json (its own file in the app folder);
   Activity is the snapshot's what-changed / recent rows with recategorize and undo. The data and the plan edits
   live in useMoneyData, so the Money app's Settings sheet can edit the same plan. */
import { useState } from "react";
import { loadDismissed, reviewItems, saveDismissed } from "./lib/review.ts";
import type { Money } from "./lib/snapshot.ts";
import type { Sender } from "./Answer.tsx";
import type { NoteSender } from "./MoneyNotes.tsx";
import type { MoneyData } from "./lib/useMoneyData.ts";
import { TabBar, TABS, Title } from "./Chrome.tsx";
import type { Tab } from "./Chrome.tsx";
import { shortDate } from "./lib/moneyFormat.ts";
import { MoneyOverview, MoneyOverviewBody } from "./MoneyOverview.tsx";
import { MoneySpending } from "./MoneySpending.tsx";
import MoneyPlan from "./MoneyPlan.tsx";
import { MoneyInvest } from "./MoneyInvest.tsx";
import MoneyActivity from "./MoneyActivity.tsx";

const savedSub = (): Tab => {
  try {
    const s = localStorage.getItem("bm-money-tab");
    return TABS.some(([k]) => k === s) ? (s as Tab) : "overview";
  } catch { return "overview"; }
};

/** The four Money screens over data the caller holds (the Money app holds them). */
export function MoneyScreens({ d, data, send, sendNote, can, onRefresh, onSettings }: { d: MoneyData; data?: Money; send: Sender; sendNote: NoteSender; can: boolean; onRefresh: () => void; onSettings: () => void }) {
  const [sub, setSub] = useState<Tab>(savedSub);
  const [dismissed, setDismissed] = useState<string[]>(loadDismissed);
  const dismiss = (key: string) => setDismissed((d) => saveDismissed([...d, key]));
  const pick = (s: Tab) => { setSub(s); window.scrollTo(0, 0); try { localStorage.setItem("bm-money-tab", s); } catch { /* ignore */ } };
  const { file, view, plan, draft, status, offline, error } = d;
  const through = file ? `Through ${shortDate(file.data_through)}` : "";
  const title = TABS.find(([k]) => k === sub)![1];

  return <>
    {sub === "overview" && file && view
      ? <MoneyOverview m={view} offline={offline} through={through} onRefresh={onRefresh} onSettings={onSettings} />
      : <Title title={title} right={through} onRefresh={onRefresh} onSettings={onSettings} />}
    <div className="screen">
      {offline && sub !== "overview" && <div className="status">Offline copy: showing what was saved on this phone.</div>}
      {error && <div className="status err">{error}</div>}
      {sub === "activity" ? <MoneyActivity data={data} send={send} can={can} bills={view?.bills} dismissed={dismissed} onDismiss={dismiss} file={file ?? undefined} sendNote={sendNote} /> : !file || !view ? <div className="empty">{error ? "" : "Loading Money…"}</div> : <>
        {sub === "spending" && <MoneySpending m={view} />}
        {sub === "invest" && <MoneyInvest m={view} />}
        {sub === "plan" && plan && <>
          <MoneyPlan m={file} plan={plan} setPlan={d.setPlan} />
          <div className="card mp-send">
            <div className="meta p" role="status">{status || (draft ? "Edits held here, not sent yet." : "Plan is in sync with the desk.")}</div>
            {draft && <div className="row">
              <button className="primary" disabled={!can} onClick={d.sendNow} aria-label="Send plan edits now">Send now</button>
              <button onClick={d.discard} aria-label="Discard plan edits on this phone">Discard my edits</button>
            </div>}
          </div>
        </>}
        {sub === "overview" && <MoneyOverviewBody m={view} file={file} plan={plan} reviewCount={reviewItems(data, dismissed).length} onGo={pick} />}
      </>}
    </div>
    <TabBar tab={sub} onPick={pick} badge={{ activity: reviewItems(data, dismissed).length }} />
  </>;
}
