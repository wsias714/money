import { useSyncExternalStore } from "react";
import { prunePlans, rememberPlan, type PendingPlans } from "./lib/planPending.ts";
import type { ProjectPlan } from "./lib/moneyTypes.ts";

const KEY = "bm-plan-status";
const load = (): PendingPlans => { try { return prunePlans(JSON.parse(localStorage.getItem(KEY) || "{}") as PendingPlans); } catch { return {}; } };
let state: PendingPlans = load();
const subs = new Set<() => void>();

/** Remember a plan status just sent, so every screen shows it until the file catches up. */
export function rememberPlanStatus(p: ProjectPlan, status: string) {
  state = rememberPlan(state, p, status);
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* a per-phone convenience only */ }
  subs.forEach((f) => f());
}
export const usePendingPlans = (): PendingPlans => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => state);
