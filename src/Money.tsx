/* Money: a tabbed shell. Overview, Spending and Plan read money.json (its own file in the app folder);
   Activity is the snapshot's what-changed / recent rows with recategorize and undo. The data and the plan edits
   live in useMoneyData, so the Money app's Settings sheet can edit the same plan. */
import { useMemo, useState } from "react";
import { loadDismissed, reviewItems, saveDismissed } from "./lib/review.ts";
import { withAwtCategories } from "./lib/awtCategory.ts";
import type { Money } from "./lib/snapshot.ts";
import type { Sender } from "./Answer.tsx";
import type { NoteSender } from "./MoneyNotes.tsx";
import type { DocSender } from "./MoneyTaxDocs.tsx";
import type { MoneyData } from "./lib/useMoneyData.ts";
import { resolveGo } from "./lib/goTo.ts";
import { TabBar, TABS, Title } from "./Chrome.tsx";
import type { Go, Tab } from "./Chrome.tsx";
import { shortDate } from "./lib/moneyFormat.ts";
import { moneyWarnings } from "./lib/moneyWarnings.ts";
import { MoneyOverview } from "./MoneyOverview.tsx";
import { MoneyOverviewBody } from "./MoneyHome.tsx";
import { MoneySpending } from "./MoneySpending.tsx";
import MoneyPlan from "./MoneyPlan.tsx";
import { MoneyAssets } from "./MoneyAssets.tsx";
import MoneyActivity from "./MoneyActivity.tsx";

const savedSub = (): Tab => {
  try {
    const raw = localStorage.getItem("bm-money-tab");
    const s = raw === "invest" ? "assets" : raw;   // the tab was called Invest until 12-20
    return TABS.some(([k]) => k === s) ? (s as Tab) : "overview";
  } catch { return "overview"; }
};

/** The four Money screens over data the caller holds (the Money app holds them). */
export function MoneyScreens({ d, data: snapshot, canTick, send, sendNote, sendDoc, can, onRefresh, onSettings }: { d: MoneyData; data?: Money; canTick: boolean; send: Sender; sendNote: NoteSender; sendDoc: DocSender; can: boolean; onRefresh: () => void; onSettings: () => void }) {
  const data = useMemo(() => snapshot && withAwtCategories(snapshot, d.file), [snapshot, d.file]);
  const [sub, setSub] = useState<Tab>(savedSub);
  const [normalMerchants, setNormalMerchants] = useState<string[]>(loadDismissed);
  const setMerchantNormal = (key: string, normal: boolean) => setNormalMerchants((items) => saveDismissed(normal
    ? [...items.filter((x) => x !== key), key]
    : items.filter((x) => x !== key)));
  const [focus, setFocus] = useState<{ sub?: Go["sub"]; cat?: string; vendor?: string; flow?: Go["flow"]; month?: string; view?: Go["view"]; n: number } | null>(null);   // where a tap on a tile or insight asked to land
  const pick = (s: Tab) => { setSub(s); setFocus(null); window.scrollTo(0, 0); try { localStorage.setItem("bm-money-tab", s); } catch { /* ignore */ } };
  const go = (to: Go) => { const g = resolveGo(to); pick(g.tab); setFocus({ sub: g.sub, cat: g.cat, vendor: g.vendor, flow: g.flow, month: g.month, view: g.view, n: Date.now() }); };
  const { file, view, plan, draft, status, offline, error } = d;
  const planSend = <div className="card mp-send">
    <div className="meta p" role="status">{status || (draft ? "Edits held here, not sent yet." : "Plan is in sync with the desk.")}</div>
    {draft && <div className="row">
      <button className="primary" disabled={!can} onClick={d.sendNow} aria-label="Send plan edits now">Send now</button>
      <button disabled={d.sending} onClick={d.discard} aria-label="Discard plan edits on this phone">Discard my edits</button>
    </div>}
  </div>;
  const through = file ? `Through ${shortDate(file.data_through)}` : "";
  const mins = file ? Math.max(0, Math.round((Date.now() - Date.parse(file.built_at)) / 60000)) : null;
  const updated = file && mins != null && !Number.isNaN(mins) ? `Desk updated ${mins < 1 ? "just now" : mins < 60 ? `${mins} min ago` : mins < 1440 ? `${Math.round(mins / 60)} h ago` : `${Math.round(mins / 1440)} d ago`}` : undefined;
  const warnings = moneyWarnings({ fileProblem: data?.file_problem, builtAt: file?.built_at, dataThrough: file?.data_through });
  const title = TABS.find(([k]) => k === sub)![1];

  return <>
    {sub === "overview" && file && view
      ? <MoneyOverview m={view} offline={offline} through={through} updated={updated} onRefresh={onRefresh} onSettings={onSettings} go={go} />
      : <Title title={title} right={through} onRefresh={onRefresh} onSettings={onSettings} />}
    <div className="screen">
      {warnings.map((warning, i) => <div className="status err" role="status" key={`${i}:${warning}`}>{warning}</div>)}
      {offline && sub !== "overview" && <div className="status">Offline copy: showing what was saved on this phone.</div>}
      {error && <div className="status err">{error}</div>}
      {sub === "activity" ? <MoneyActivity data={data} send={send} can={can} bills={view?.bills} normalMerchants={normalMerchants} setMerchantNormal={setMerchantNormal} file={file ?? undefined} sendNote={sendNote} sendDoc={sendDoc} go={go} /> : !file || !view ? <div className="empty">{error ? "" : "Loading Money…"}</div> : <>
        {sub === "spending" && <MoneySpending key={`sp-${focus?.n ?? 0}`} m={view} recent={data?.recent ?? []} focusCat={focus?.cat} focusVendor={focus?.vendor} focusFlow={focus?.flow} focusMonth={focus?.month} go={go} data={data} send={send} can={can} />}
        {sub === "assets" && <>
          <MoneyAssets key={`as-${focus?.n ?? 0}`} m={view} plan={plan ?? null} setPlan={d.setPlan} go={go} send={send} can={can} initial={focus?.view} />
          {(draft || status) && planSend}
        </>}
        {sub === "plan" && plan && <>
          <MoneyPlan key={`pl-${focus?.n ?? 0}`} m={file} plan={plan} setPlan={d.setPlan} go={go} initial={focus?.sub} send={send} can={can} canTick={canTick} />
          {planSend}
        </>}
        {sub === "overview" && <MoneyOverviewBody m={view} plan={plan} data={data} reviewCount={reviewItems(data, normalMerchants).length} onGo={go} />}
      </>}
    </div>
    <TabBar tab={sub} onPick={pick} badge={{ activity: reviewItems(data, normalMerchants).length }} />
  </>;
}
