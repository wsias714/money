/* The rules for sending plan edits, kept apart from the Dropbox code so they can be tested under plain node.

   Bench applies a plan edit only if its base_version is the current plan version, and it applies on a 15-minute tick.
   So sends go one at a time: while the last one waits on the desk the next waits behind it, and once the saved plan has
   moved the draft is rebuilt on that version, never on the old one: what the phone changed goes onto the plan as it is now, and what
   someone else saved meanwhile stays. */
import type { MoneyFile, PlanState } from "./moneyTypes.ts";
import { hadItsChance } from "./waiting.ts";
import { mergePlan, same } from "./planMerge.ts";

/** from: the saved plan the edit began on, so a save made elsewhere meanwhile can be told from the phone's own change. Drafts held by a
    build before 12-27 do not have it. */
export interface Draft { base: number; state: PlanState; from?: PlanState }
/** sig: the exact plan that was sent, to tell it from edits made since. */
export interface SentMark { base: number; at: number; sig?: string }

/** Plan fields the desk retired on 12-09. It refuses a plan carrying one every time, and a draft held since before then still does. */
const RETIRED = ["tax_dcap", "tax_ncpt_defer"];
const retired = (state: object): boolean => RETIRED.some((k) => k in state);
const current = (state: PlanState): PlanState => Object.fromEntries(Object.entries(state).filter(([k]) => !RETIRED.includes(k))) as unknown as PlanState;

/** Does the saved plan hold what was sent? Only the keys that were sent count: the desk sets the version and date and fills in defaults. */
function holds(plan: PlanState, sig: string): boolean {
  let sent: Record<string, unknown>;
  try { sent = JSON.parse(sig) as Record<string, unknown>; } catch { return true; }
  const saved = plan as unknown as Record<string, unknown>;
  return Object.keys(sent).every((k) => k === "version" || k === "updated_at" || same(sent[k], saved[k]));
}

/** After a send: applied once the file's plan version moved past the base; refused if a file built well after the
    send still does not have it. Until such a file comes it is waiting, however long that takes: the desk may be asleep. One version on but holding another plan: an edit from
    elsewhere got there first and the desk turned this one down, so it is refused, not applied. */
export function sendStatus(sent: SentMark | null, file: MoneyFile | null): "none" | "waiting" | "applied" | "refused" {
  if (!sent || !file) return "none";
  if (file.plan.version === sent.base + 1 && sent.sig && !holds(file.plan, sent.sig)) return "refused";
  if (file.plan.version > sent.base) return "applied";
  if (!hadItsChance(file.built_at, sent.at)) return "waiting";
  const was = parse(sent.sig);
  return was && retired(was) ? "none" : "refused";      // refused only for a retired field: send it again without
}

export type SendStep =
  | { action: "idle" }                                     // nothing held
  | { action: "wait" }                                     // an earlier edit has not shown up in the file yet
  | { action: "refused" }                                  // it did not land in time; the person decides
  | { action: "clash"; what: string[] }                    // the same thing was changed elsewhere; the person decides
  | { action: "send"; draft: Draft; clearMark: boolean };  // send this draft (rebased onto the saved plan when that moved)

const parse = (sig: string | undefined): PlanState | undefined => { try { return sig ? JSON.parse(sig) as PlanState : undefined; } catch { return undefined; } };
/** The draft on the saved plan as it is now. When that is exactly our own last edit, the draft (made after it) stands as it is. */
export function rebase(draft: Draft, plan: PlanState, mark: SentMark | null): { draft: Draft; clash: string[] } {
  if (draft.base >= plan.version) return { draft, clash: [] };
  const on = (state: PlanState) => ({ base: plan.version, state, from: plan });
  if (mark?.sig && plan.version === mark.base + 1 && holds(plan, mark.sig)) return { draft: on(draft.state), clash: [] };
  if (!draft.from) return { draft: on(draft.state), clash: ["plan"] };
  const { state, clash } = mergePlan(draft.from, plan, draft.state, parse(mark?.sig));
  return { draft: on(state), clash };
}

/** What to do with a held draft. `force` is the person's own Send now, which also goes after a refusal or a clash (the phone's value wins). */
export function nextSendStep(draft: Draft | null, mark: SentMark | null, file: MoneyFile | null, force: boolean): SendStep {
  if (!draft || !file) return { action: "idle" };
  const st = sendStatus(mark, file);
  if (st === "waiting" && !force) return { action: "wait" };
  if (st === "refused" && !force) return { action: "refused" };
  const { draft: next, clash } = rebase(draft, file.plan, st === "refused" ? null : mark);
  if (clash.length && !force) return { action: "clash", what: clash };
  return { action: "send", draft: { ...next, state: current(next.state) }, clearMark: st === "applied" || st === "refused" };
}

/** The sent edit has landed: the draft is done if it is exactly what was sent, otherwise newer edits are waiting to go. */
export const afterApplied = (draft: Draft | null, mark: SentMark | null): "none" | "drop" | "resend" =>
  !draft ? "none" : mark?.sig === JSON.stringify(draft.state) ? "drop" : "resend";
