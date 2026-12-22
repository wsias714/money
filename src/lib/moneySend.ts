/* The rules for sending plan edits, kept apart from the Dropbox code so they can be tested under plain node.

   Bench applies a plan edit only if its base_version is the current plan version, and it applies on a 15-minute tick.
   So sends go one at a time: while the last one waits on the desk the next waits behind it, and once the saved plan has
   moved the draft is rebuilt on that version, never on the old one. */
import type { MoneyFile, PlanState } from "./moneyTypes.ts";

export interface Draft { base: number; state: PlanState }
/** sig: the exact plan that was sent, to tell it from edits made since. */
export interface SentMark { base: number; at: number; sig?: string }

const canon = (v: unknown): unknown => (typeof v === "string" ? v.trim().replace(/\s+/g, " ")
  : Array.isArray(v) ? v.map(canon)
  : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, canon(x)])) : v);
/** Does the saved plan hold what was sent? Only the keys that were sent count: the desk sets the version and date and fills in defaults. */
function holds(plan: PlanState, sig: string): boolean {
  let sent: Record<string, unknown>;
  try { sent = JSON.parse(sig) as Record<string, unknown>; } catch { return true; }
  const saved = plan as unknown as Record<string, unknown>;
  return Object.keys(sent).every((k) => k === "version" || k === "updated_at" || JSON.stringify(canon(sent[k])) === JSON.stringify(canon(saved[k])));
}

/** After a send: applied once the file's plan version moved past the base; refused if it has not after 30 minutes
    (Bench applies on a 15-minute tick and the file follows on the next one). One version on but holding another plan: an edit from
    elsewhere got there first and the desk turned this one down, so it is refused, not applied. */
export function sendStatus(sent: SentMark | null, file: MoneyFile | null, now = Date.now()): "none" | "waiting" | "applied" | "refused" {
  if (!sent || !file) return "none";
  if (file.plan.version === sent.base + 1 && sent.sig && !holds(file.plan, sent.sig)) return "refused";
  if (file.plan.version > sent.base) return "applied";
  return now - sent.at > 30 * 60000 ? "refused" : "waiting";
}

export type SendStep =
  | { action: "idle" }                                     // nothing held
  | { action: "wait" }                                     // an earlier edit has not shown up in the file yet
  | { action: "refused" }                                  // it did not land in time; the person decides
  | { action: "send"; draft: Draft; clearMark: boolean };  // send this draft (rebased onto the saved plan when that moved)

/** What to do with a held draft. `force` is the person's own Send now, which also goes after a refusal. */
export function nextSendStep(draft: Draft | null, mark: SentMark | null, file: MoneyFile | null, force: boolean, now = Date.now()): SendStep {
  if (!draft || !file) return { action: "idle" };
  const st = sendStatus(mark, file, now);
  if (st === "waiting" && !force) return { action: "wait" };
  if (st === "refused" && !force) return { action: "refused" };
  // build on the saved plan as it is now. This holds even with no mark left: reload clears the mark once the sent edit
  // shows in the file, and the newer draft that waited behind it is then sent from here, still carrying the old base.
  const draftOn = draft.base < file.plan.version ? { ...draft, base: file.plan.version } : draft;
  return { action: "send", draft: draftOn, clearMark: st === "applied" || st === "refused" };
}

/** The sent edit has landed: the draft is done if it is exactly what was sent, otherwise newer edits are waiting to go. */
export const afterApplied = (draft: Draft | null, mark: SentMark | null): "none" | "drop" | "resend" =>
  !draft ? "none" : mark?.sig === JSON.stringify(draft.state) ? "drop" : "resend";
