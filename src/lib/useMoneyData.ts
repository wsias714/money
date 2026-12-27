/* The Money data and the plan edits in flight, as one hook, so the screens and the Settings sheet share the same
   state: the loaded file, the draft plan (held on the phone until sent), and the send status.

   Sends go one at a time. Bench applies a plan edit only if its base_version is the current plan version, and it
   applies on a 15-minute tick, so a second edit sent before the first lands would carry the same base and be
   refused. The second edit waits; when the first shows up in the file, the draft is rebased onto it and sent. What the phone changed
   is merged onto a plan saved elsewhere (planMerge.ts); the same thing changed in both places is asked about. */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { afterApplied, cachedMoney, clearSent, lastSent, loadDraft, loadMoney, saveDraft, savePlan, sendStatus, SENT_NOTE } from "./money.ts";
import type { Draft } from "./money.ts";
import type { MoneyFile, PlanState } from "./moneyTypes.ts";
import { plansWaiting, withPendingPlans } from "./planPending.ts";
import { usePendingPlans } from "../usePendingPlans.ts";
import { stepsWaiting, withPendingSteps } from "./stepPending.ts";
import { usePendingSteps } from "../usePendingSteps.ts";
import { createPlanSender, REFUSED } from "./planSender.ts";

export const AUTO_SEND_MS = 4000;
const POLL_MS = 60_000;   // while a sent edit waits for Bench, look for it in the file this often

export interface MoneyData {
  file: MoneyFile | null;
  offline: boolean;
  error: string;
  /** The plan the screens show: the draft if there is one, else the saved plan. */
  plan: PlanState | undefined;
  /** The file with the shown plan in it, so every screen judges by the same (possibly unsent) numbers. */
  view: MoneyFile | null;
  draft: Draft | null;
  status: string;
  can: boolean;
  setPlan: (next: PlanState) => void;
  sendNow: () => void;
  discard: () => void;
  /** An upload is under way: it cannot be called back, so Discard waits. */
  sending: boolean;
  reload: () => Promise<void>;
}

export function useMoneyData(can: boolean): MoneyData {
  const [desk, setFile] = useState<MoneyFile | null>(() => cachedMoney().file);
  const [offline, setOffline] = useState(() => navigator.onLine === false);   // not a claim until a load fails, unless there is plainly no connection
  const [error, setError] = useState("");
  const [draft, setDraftState] = useState<Draft | null>(loadDraft);
  const [status, setStatus] = useState("");
  const [waiting, setWaiting] = useState(() => lastSent() != null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sentPlans = usePendingPlans(), sentSteps = usePendingSteps();
  const file = useMemo(() => desk && withPendingSteps(withPendingPlans(desk, sentPlans), sentSteps), [desk, sentPlans, sentSteps]);      // a plan status or a tick sent from here counts at once
  const planSent = plansWaiting(desk, sentPlans) || stepsWaiting(desk, sentSteps);
  const fileRef = useRef<MoneyFile | null>(file);
  const canRef = useRef(can);
  canRef.current = can;
  fileRef.current = file;

  const setDraft = (d: Draft | null) => { saveDraft(d); setDraftState(d); };
  const clearTimer = () => { if (timer.current) { clearTimeout(timer.current); timer.current = null; } };

  const [sending, setSending] = useState(false);
  const sender = useRef<ReturnType<typeof createPlanSender> | null>(null);
  sender.current ??= createPlanSender({ loadDraft, setDraft, lastSent, clearSent, file: () => fileRef.current,
    save: (d) => savePlan(d.state, d.base), setStatus, setWaiting, setSending, sentNote: SENT_NOTE });
  /** Send the held draft if nothing earlier is still waiting on the desk. `force` is the person's own Send now. */
  const trySend = useCallback(async (force = false) => { clearTimer(); await sender.current!.trySend(force); }, []);

  const reload = useCallback(async () => {
    const r = await loadMoney();
    if (r.file) { fileRef.current = r.file; setFile(r.file); }
    setOffline(r.offline);
    setError(r.error);
    const mark = lastSent();
    const st = sendStatus(mark, r.file);
    if (st === "applied") {
      setWaiting(false);
      const next = afterApplied(loadDraft(), mark);
      setStatus("");
      if (next !== "resend") clearSent();                                                         // a newer edit still needs the mark, to know what in the file is ours
      if (next === "drop") setDraft(null);                                                        // exactly what was sent: done
      else if (next === "resend" && canRef.current) void trySend();                               // newer edits waited: send them now
    } else if (st === "refused") {
      setStatus(REFUSED);
    } else if (st === "waiting") {
      setWaiting(true);
    }
  }, [trySend]);
  useEffect(() => { void reload(); }, [reload, can]);

  // an edit held from an earlier visit, or made while offline, goes out once there is a login
  useEffect(() => {
    if (can && loadDraft() && !timer.current && sendStatus(lastSent(), fileRef.current) !== "refused") timer.current = setTimeout(() => void trySend(), AUTO_SEND_MS);
  }, [can, trySend]);
  // while an edit waits for Bench, look for it in the file
  useEffect(() => {
    if (!waiting && !planSent) return;
    const id = setInterval(() => { if (document.visibilityState === "visible") void reload(); }, POLL_MS);
    return () => clearInterval(id);
  }, [waiting, planSent, reload]);
  useEffect(() => clearTimer, []);

  const plan = draft?.state ?? file?.plan;
  const setPlan = useCallback((next: PlanState) => {
    const f = fileRef.current;
    if (!f) return;
    const cur = loadDraft();
    const d: Draft = { base: cur?.base ?? f.plan.version, state: next, from: cur && cur.base !== f.plan.version ? cur.from : cur?.from ?? f.plan };
    setDraft(d);
    clearTimer();
    if (canRef.current) { setStatus("Edited here, sending shortly…"); timer.current = setTimeout(() => void trySend(), AUTO_SEND_MS); }
    else setStatus("Edited here. Connect Dropbox to send it.");
  }, [trySend]);
  const sendNow = useCallback(() => { void trySend(true); }, [trySend]);
  const discard = useCallback(() => { if (sender.current!.discard()) clearTimer(); }, []);

  const view = file && plan ? { ...file, plan } : file;
  return { file, offline, error, plan, view, draft, status, can, setPlan, sendNow, discard, sending, reload };
}
