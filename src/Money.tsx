/* Money: a tabbed shell. Overview, Spending and Plan read money.json (its own file in the app folder);
   Activity is the snapshot's what-changed / recent rows with recategorize and undo. The data and the plan edits
   live in useMoneyData, so the Money app's Settings sheet can edit the same plan. */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useReview } from "./useReview.ts";
import { DeskContext } from "./useDesk.ts";
import type { Desk } from "./useDesk.ts";
import { chargeIndex, findCharge } from "./lib/chargeIndex.ts";
import { overlay } from "./lib/outbox.ts";
import { withBillStops } from "./lib/billStops.ts";
import { withIncome } from "./lib/income.ts";
import { useOutbox } from "./outboxStore.ts";
import { OutboxNote } from "./Outbox.tsx";
import { shopName } from "./lib/shopName.ts";
import type { Charge } from "./lib/moneyTypes.ts";
import { ChargeSheet } from "./ChargeSheet.tsx";
import { ToastBar } from "./Toast.tsx";
import { withAwtCategories } from "./lib/awtCategory.ts";
import type { Money } from "./lib/snapshot.ts";
import type { Sender } from "./Answer.tsx";
import type { NoteSender } from "./MoneyNotes.tsx";
import type { DocSender } from "./MoneyTaxDocs.tsx";
import type { MoneyData } from "./lib/useMoneyData.ts";
import { resolveGo } from "./lib/goTo.ts";
import { sheets, TabBar, TABS, Title } from "./Chrome.tsx";
import type { Go, Tab } from "./Chrome.tsx";
import { shortDate } from "./lib/moneyFormat.ts";
import { moneyWarnings } from "./lib/moneyWarnings.ts";
import { MoneyOverview } from "./MoneyOverview.tsx";
import { MoneyOverviewBody } from "./MoneyHome.tsx";
import { MoneySpending, type SpendSpot } from "./MoneySpending.tsx";
import MoneyPlan from "./MoneyPlan.tsx";
import { MoneyAssets } from "./MoneyAssets.tsx";
import MoneyActivity, { type ActivitySpot, type ActivityView } from "./MoneyActivity.tsx";

type Focus = { sub?: Go["sub"]; cat?: string; vendor?: string; flow?: Go["flow"]; month?: string; view?: Go["view"]; seg?: ActivityView; bills?: boolean; act?: ActivitySpot; sp?: SpendSpot; n: number };   // act, sp: the screen as it was, for Back

const savedSub = (): Tab => {
  try {
    const raw = localStorage.getItem("bm-money-tab");
    const s = raw === "invest" ? "assets" : raw;   // the tab was called Invest until 12-20
    return TABS.some(([k]) => k === s) ? (s as Tab) : "overview";
  } catch { return "overview"; }
};

/** The four Money screens over data the caller holds (the Money app holds them). */
export function MoneyScreens({ d, data: snapshot, accepts, send, sendNote, sendDoc, can, onRefresh, onSettings }: { d: MoneyData; data?: Money; accepts?: string[]; send: Sender; sendNote: NoteSender; sendDoc: DocSender; can: boolean; onRefresh: () => void; onSettings: () => void }) {
  const outbox = useOutbox();
  const canTick = !!accepts?.includes("money_step");
  const data = useMemo(() => {
    if (!snapshot) return snapshot;
    const known = chargeIndex(d.file, snapshot);
    const row = (id: string) => { const c = known.byId.get(id); return c ? { date: c.d, merchant: c.v, amount: c.a } : undefined; };
    return withAwtCategories(overlay(snapshot, outbox, row), d.file);   // edits still on their way show now
  }, [snapshot, d.file, outbox]);
  const [sub, setSub] = useState<Tab>(savedSub);
  const { offline, error, plan, draft, status } = d;
  // edits on their way that change the money file's own figures show now, as the snapshot's do
  const desked = useMemo(() => d.file && withBillStops(d.file, outbox), [d.file, outbox]);       // the desk's own figures
  const file = useMemo(() => desked && withIncome(desked, plan), [desked, plan]);                   // with his income figures and gifts
  const view = useMemo(() => d.view && withIncome(withBillStops(d.view, outbox), plan), [d.view, outbox, plan]);
  const review = useReview(data, send);
  const index = useMemo(() => chargeIndex(d.file, data), [d.file, data]);
  const [charge, setCharge] = useState<Charge | null>(null);   // the charge open over the screen
  const desk: Desk = { data, file: file ?? undefined, send, can, review, accepts, find: (row) => findCharge(index, row), openCharge: setCharge };
  const [focus, setFocus] = useState<Focus | null>(null);   // where a tap on a tile or insight asked to land
  const pick = (s: Tab) => { setSub(s); setFocus(null); try { localStorage.setItem("bm-money-tab", s); } catch { /* ignore */ } };
  // A tap that changes tab remembers where it came from; Back (the phone's, or the link) returns there, scrolled as it was.
  const trail = useRef<{ tab: Tab; y: number; focus: Focus | null }[]>([]);
  const [depth, setDepth] = useState(0), restore = useRef(0);
  const actSpot = useRef<ActivitySpot | undefined>(undefined), spSpot = useRef<SpendSpot | undefined>(undefined);   // what each screen is showing now
  const go = (to: Go) => {
    const g = resolveGo(to);
    if (g.tab !== sub) {
      trail.current.push({ tab: sub, y: window.scrollY, focus: sub === "activity" ? { act: actSpot.current, n: 0 } : sub === "spending" ? { ...focus, sp: spSpot.current, n: 0 } : focus });
      window.history.pushState({ moRet: trail.current.length }, "");
      setDepth(trail.current.length);
    }
    pick(g.tab); setFocus({ sub: g.sub, cat: g.cat, vendor: g.vendor, flow: g.flow, month: g.month, view: g.view, seg: g.seg, bills: g.bills, n: Date.now() });
  };
  useEffect(() => {
    const pop = (e: PopStateEvent) => {
      const to = (e.state as { moRet?: number } | null)?.moRet ?? 0;
      if (to >= trail.current.length) return;
      const back = trail.current[to];
      trail.current.length = to; setDepth(to); restore.current = back.y;
      pick(back.tab); setFocus({ ...back.focus, n: Date.now() });
    };
    window.addEventListener("popstate", pop);
    return () => window.removeEventListener("popstate", pop);
  }, []);
  /** A tab tapped in the bar opens at its first screen and at the top, the tab already open included. Plan comes back to the view last used; tapped again it goes to Outlook. */
  const tap = (s: Tab) => { trail.current = []; setDepth(0); pick(s); if (s === sub) setFocus({ sub: s === "plan" ? "out" : undefined, n: Date.now() }); sheets.unwind(); window.scrollTo(0, 0); };
  useLayoutEffect(() => { window.scrollTo(0, restore.current); restore.current = 0; }, [sub, focus?.n]);   // once the new screen is up: before that it is the old one that moves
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
  const label = (t: Tab) => TABS.find(([k]) => k === t)![1];
  const title = label(sub);
  const from = depth > 0 && trail.current[depth - 1] ? label(trail.current[depth - 1].tab) : undefined;
  const drilled = sub === "spending" && !!(focus?.cat || focus?.vendor || focus?.flow);   // Spending's own page header carries the link then

  return <DeskContext.Provider value={desk}>
    <div className={`topcover${sub === "overview" ? " navy" : ""}`} aria-hidden="true" />
    {sub === "overview" && file && view
      ? <MoneyOverview m={view} offline={offline} through={through} updated={updated} onSearch={() => go({ tab: "activity", seg: "all" })} onRefresh={onRefresh} onSettings={onSettings} go={go} />
      : <Title title={title} right={through} onSearch={() => go({ tab: "activity", seg: "all" })} onRefresh={onRefresh} onSettings={onSettings} />}
    <div className="screen">
      {from && !drilled && <button className="backlink" onClick={() => window.history.back()}>‹ {from}</button>}
      {warnings.map((warning, i) => <div className="status err" role="status" key={`${i}:${warning}`}>{warning}</div>)}
      {offline && sub !== "overview" && <div className="status">Offline copy: showing what was saved on this phone.</div>}
      {error && <div className="status err">{error}</div>}
      <OutboxNote name={(id) => shopName(index.byId.get(id)?.v ?? "").name || "a charge"} project={(key) => data?.links?.targets.find((t) => t.key === key)?.label ?? "a project"}
        open={(id) => { const c = index.byId.get(id); if (c) setCharge(c); }} />
      {sub === "activity" ? <MoneyActivity key={`ac-${focus?.n ?? 0}`} initial={focus?.seg} spot={focus?.act} onSpot={(s) => { actSpot.current = s; }} data={data} send={send} can={can} file={file ?? undefined} sendNote={sendNote} /> : !file || !view ? <div className="empty">{error ? "" : "Loading Money…"}</div> : <>
        {sub === "spending" && <MoneySpending key={`sp-${focus?.n ?? 0}`} m={view} recent={data?.recent ?? []} focusCat={focus?.cat} focusVendor={focus?.vendor} focusFlow={focus?.flow} focusMonth={focus?.month} bills={focus?.bills} spot={focus?.sp} onSpot={(s) => { spSpot.current = s; }} from={from} go={go} data={data} send={send} can={can} />}
        {sub === "assets" && <>
          <MoneyAssets key={`as-${focus?.n ?? 0}`} m={view} plan={plan ?? null} setPlan={d.setPlan} go={go} send={send} can={can} initial={focus?.view} />
          {(draft || status) && planSend}
        </>}
        {sub === "plan" && plan && <>
          <MoneyPlan key={`pl-${focus?.n ?? 0}`} m={file} desk={desked!} takesIncome={!!accepts?.includes("money_plan_income")} plan={plan} setPlan={d.setPlan} go={go} initial={focus?.sub} send={send} can={can} canTick={canTick} sendDoc={sendDoc} links={data?.links} />
          {planSend}
        </>}
        {sub === "overview" && <MoneyOverviewBody m={view} plan={plan} data={data} reviewCount={review.cards.length} onGo={go} send={canTick ? send : undefined} can={can} />}
      </>}
    </div>
    <TabBar tab={sub} onPick={tap} badge={{ activity: review.cards.length }} />
    {charge && <ChargeSheet key={charge.i} c={charge} vendorPage={index.vendors.has(charge.v)} onClose={() => setCharge(null)} go={go} />}
    <ToastBar />
  </DeskContext.Provider>;
}
