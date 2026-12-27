import { useSyncExternalStore } from "react";
import { prunePlans, rememberPlan, type PendingPlans } from "./lib/planPending.ts";
import { hear, type Word } from "./lib/waiting.ts";
import type { ProjectPlan } from "./lib/moneyTypes.ts";

const KEY = "bm-plan-status";
const load = (): PendingPlans => { try { return prunePlans(JSON.parse(localStorage.getItem(KEY) || "{}") as PendingPlans); } catch { return {}; } };
let state: PendingPlans = load();
const subs = new Set<() => void>();

/** Remember a plan status just sent, so every screen shows it until the file catches up. */
export const rememberPlanStatus = (p: ProjectPlan, status: string) => set(rememberPlan(state, p, status));
export const heardPlan = (id: string, token: string, word: Word) => set(hear(state, id, word, (e) => e.token === token));
function set(n: PendingPlans) {
  if (n === state) return;
  state = n;
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* a per-phone convenience only */ }
  subs.forEach((f) => f());
}
export const usePendingPlans = (): PendingPlans => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => state);
