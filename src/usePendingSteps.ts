import { useSyncExternalStore } from "react";
import { pruneSteps, rememberStep, type PendingSteps } from "./lib/stepPending.ts";
import { hear, type Word } from "./lib/waiting.ts";
import { localDay } from "./lib/moneyFormat.ts";
import { moneyStep } from "./lib/inbox.ts";
import type { Sender } from "./Answer.tsx";
import type { DeferralRow } from "./lib/moneyTypes.ts";

const KEY = "bm-tax-steps";
const load = (): PendingSteps => { try { return pruneSteps(JSON.parse(localStorage.getItem(KEY) || "{}") as PendingSteps); } catch { return {}; } };
let state: PendingSteps = load();
const subs = new Set<() => void>();
const set = (n: PendingSteps) => {
  state = n;
  try { localStorage.setItem(KEY, JSON.stringify(n)); } catch { /* a per-phone convenience only */ }
  subs.forEach((f) => f());
};

/** Tick (or untick) tax to-dos: shown at once on every screen, put back if it could not be sent. "" or the reason. */
export async function sendSteps(year: number, rows: DeferralRow[], done: boolean, send: Sender): Promise<string> {
  for (const r of rows.filter((x) => !!x.sent !== done)) {
    const key = `${year}:${r.id}`, before = state[key];
    set(rememberStep(state, year, r.id, r.sent, done, localDay()));
    const err = await send(moneyStep(year, r.id, done));
    if (err) { const { [key]: _gone, ...rest } = state; set(before ? { ...rest, [key]: before } : rest); return err; }
  }
  return "";
}
export const heardStep = (year: number, step: string, done: boolean, word: Word) => { const n = hear(state, `${year}:${step}`, word, (e) => !!e.sent === done); if (n !== state) set(n); };
export const usePendingSteps = (): PendingSteps => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => state);
