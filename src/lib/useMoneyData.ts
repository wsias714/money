/* The Money data and the plan edits in flight, as one hook, so the screens and the Settings sheet share the same
   state: the loaded file, the draft plan (held on the phone until sent), and the send status.

   Sends go one at a time. Bench applies a plan edit only if its base_version is the current plan version, and it
   applies on a 15-minute tick, so a second edit sent before the first lands would carry the same base and be
   refused. The second edit waits; when the first shows up in the file, the draft is rebased onto it and sent. */
import { useCallback, useEffect, useRef, useState } from "react";
import { afterApplied, cachedMoney, clearSent, lastSent, loadDraft, loadMoney, nextSendStep, saveDraft, savePlan, sendStatus, SENT_NOTE } from "./money.ts";
import type { Draft } from "./money.ts";
import type { MoneyFile, PlanState } from "./moneyTypes.ts";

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
  reload: () => Promise<void>;
}

const WAITING = "Waiting for the desk to apply your last change; the next one is sent right after it.";
const REFUSED = "The desk did not apply your last plan change (the plan version did not move). It may have changed elsewhere; your edits are kept here. Send now tries again.";

export function useMoneyData(can: boolean): MoneyData {
  const [file, setFile] = useState<MoneyFile | null>(() => cachedMoney().file);
  const [offline, setOffline] = useState(true);
  const [error, setError] = useState("");
  const [draft, setDraftState] = useState<Draft | null>(loadDraft);
  const [status, setStatus] = useState("");
  const [waiting, setWaiting] = useState(() => lastSent() != null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fileRef = useRef<MoneyFile | null>(file);
  const canRef = useRef(can);
  canRef.current = can;
  fileRef.current = file;

  const setDraft = (d: Draft | null) => { saveDraft(d); setDraftState(d); };
  const clearTimer = () => { if (timer.current) { clearTimeout(timer.current); timer.current = null; } };

  /** Send the held draft if nothing earlier is still waiting on the desk. `force` is the person's own Send now. */
  const trySend = useCallback(async (force = false) => {
    clearTimer();
    const step = nextSendStep(loadDraft(), lastSent(), fileRef.current, force);
    if (step.action === "idle") return;
    if (step.action === "wait") { setStatus(WAITING); setWaiting(true); return; }
    if (step.action === "refused") { setStatus(REFUSED); return; }
    if (step.clearMark) clearSent();
    if (step.draft !== loadDraft()) setDraft(step.draft);
    setStatus("Sending…");
    const err = await savePlan(step.draft.state, step.draft.base);
    setStatus(err || SENT_NOTE);
    setWaiting(lastSent() != null);
  }, []);

  const reload = useCallback(async () => {
    const r = await loadMoney();
    if (r.file) { fileRef.current = r.file; setFile(r.file); }
    setOffline(r.offline);
    setError(r.error);
    const mark = lastSent();
    const st = sendStatus(mark, r.file);
    if (st === "applied") {
      clearSent();
      setWaiting(false);
      const next = afterApplied(loadDraft(), mark);
      setStatus("");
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
    if (!waiting) return;
    const id = setInterval(() => { if (document.visibilityState === "visible") void reload(); }, POLL_MS);
    return () => clearInterval(id);
  }, [waiting, reload]);
  useEffect(() => clearTimer, []);

  const plan = draft?.state ?? file?.plan;
  const setPlan = useCallback((next: PlanState) => {
    const f = fileRef.current;
    if (!f) return;
    const cur = loadDraft();
    const d = { base: cur?.base ?? f.plan.version, state: next };
    setDraft(d);
    clearTimer();
    if (canRef.current) { setStatus("Edited here, sending shortly…"); timer.current = setTimeout(() => void trySend(), AUTO_SEND_MS); }
    else setStatus("Edited here. Connect Dropbox to send it.");
  }, [trySend]);
  const sendNow = useCallback(() => { void trySend(true); }, [trySend]);
  const discard = useCallback(() => { clearTimer(); setDraft(null); setStatus(""); }, []);

  const view = file && plan ? { ...file, plan } : file;
  return { file, offline, error, plan, view, draft, status, can, setPlan, sendNow, discard, reload };
}
