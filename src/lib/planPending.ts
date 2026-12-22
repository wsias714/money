/* A project plan's status change sent from this phone and not yet in the file. The desk applies it within about 15 minutes and
   gives the plan a new token; until then the list, Home and the totals would keep showing the old status. Same idea as
   recatPending.ts: remember what was sent, show it meanwhile, and believe the file as soon as it moves. Pure and storage-free. */
import { PENDING_MS } from "./recatPending.ts";
import type { MoneyFile, ProjectPlan } from "./moneyTypes.ts";

export type PendingPlan = { token: string; status: ProjectPlan["status"]; at: number };
export type PendingPlans = Record<string, PendingPlan>;

const live = (e: PendingPlan | undefined, p: ProjectPlan, now: number) => !!e && !!p.token && e.token === p.token && now - e.at <= PENDING_MS;

/** The file with the sent statuses in it (each marked `sent`). The same object back when nothing is waiting. */
export function withPendingPlans(m: MoneyFile, map: PendingPlans, now = Date.now()): MoneyFile {
  if (!m.project_plans?.some((p) => live(map[p.id], p, now))) return m;
  return { ...m, project_plans: m.project_plans.map((p) => (live(map[p.id], p, now) ? { ...p, status: map[p.id].status, sent: true } : p)) };
}

/** Something sent is still not in the file: keep looking for it. */
export const plansWaiting = (m: MoneyFile | null, map: PendingPlans, now = Date.now()): boolean =>
  !!m?.project_plans?.some((p) => live(map[p.id], p, now));

export const rememberPlan = (map: PendingPlans, p: ProjectPlan, status: string, now = Date.now()): PendingPlans =>
  p.token ? { ...prunePlans(map, now), [p.id]: { token: p.token, status: status as ProjectPlan["status"], at: now } } : map;

export const prunePlans = (map: PendingPlans, now = Date.now()): PendingPlans =>
  Object.fromEntries(Object.entries(map).filter(([, e]) => now - e.at <= PENDING_MS));
