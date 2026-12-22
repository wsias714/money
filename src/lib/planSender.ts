/* Sending and discarding plan edits, without React, so the order of events can be tested under plain node.

   An upload that has started cannot be called back: Dropbox may already hold the file when the phone gives up on it.
   So while a send is under way Discard is refused (the screens disable the button), instead of clearing the draft
   on the phone while the same plan still lands in the desk. */
import { nextSendStep, sendStatus } from "./moneySend.ts";
import type { Draft, SentMark } from "./moneySend.ts";
import type { MoneyFile } from "./moneyTypes.ts";

export interface SenderDeps {
  loadDraft: () => Draft | null;
  setDraft: (d: Draft | null) => void;
  lastSent: () => SentMark | null;
  clearSent: () => void;
  file: () => MoneyFile | null;
  /** Writes the plan; resolves to "" on success, else the reason. */
  save: (d: Draft) => Promise<string>;
  setStatus: (s: string) => void;
  setWaiting: (w: boolean) => void;
  setSending: (s: boolean) => void;
  sentNote: string;
}

export const WAITING = "Waiting for the desk to apply your last change; the next one is sent right after it.";
export const REFUSED = "The desk did not apply your last plan change. The plan may have been changed elsewhere first; your edits are kept here. Send now tries again.";
export const BUSY = "Already sending; that cannot be called back. Once it is sent you can discard any later edits.";

export function createPlanSender(deps: SenderDeps) {
  let inFlight = false;

  /** Send the held draft if nothing earlier is still waiting on the desk. `force` is the person's own Send now. */
  async function trySend(force = false): Promise<void> {
    if (inFlight) return;                                    // one upload at a time; the next goes after this one lands
    const step = nextSendStep(deps.loadDraft(), deps.lastSent(), deps.file(), force);
    if (step.action === "idle") return;
    if (step.action === "wait") { deps.setStatus(WAITING); deps.setWaiting(true); return; }
    if (step.action === "refused") { deps.setStatus(REFUSED); return; }
    if (step.clearMark) deps.clearSent();
    if (step.draft !== deps.loadDraft()) deps.setDraft(step.draft);
    inFlight = true;
    deps.setSending(true);
    deps.setStatus("Sending…");
    try {
      const err = await deps.save(step.draft);
      deps.setStatus(err || deps.sentNote);
    } finally {
      inFlight = false;
      deps.setSending(false);
    }
    deps.setWaiting(deps.lastSent() != null);
  }

  /** Drop the edits held on this phone. Returns false, keeping them, while an upload of them is under way. */
  function discard(): boolean {
    if (inFlight) { deps.setStatus(BUSY); return false; }
    if (sendStatus(deps.lastSent(), deps.file()) === "refused") { deps.clearSent(); deps.setWaiting(false); }   // nothing is coming: stop saying so
    deps.setDraft(null);
    deps.setStatus("");
    return true;
  }

  return { trySend, discard, sending: () => inFlight };
}
