/* A "Sent" tick on a tax to-do, set on this phone and not in the file yet. Same idea as planPending.ts: show what was sent until
   the file says something new, then believe the file. A file built well after the tick and still without it means the desk did not
   take it: the tick comes off and the row says so. Pure and storage-free. */
import { PENDING_MS } from "./recatPending.ts";
import type { MoneyFile } from "./moneyTypes.ts";

/** `was` is what the file said when the tick was sent; `sent` is what to show meanwhile (null: not sent). */
export type PendingStep = { was: string | null; sent: string | null; at: number };
export type PendingSteps = Record<string, PendingStep>;

const keyOf = (year: number, step: string) => `${year}:${step}`;
/** The desk reads the inbox every 15 minutes; by a file this much younger than the tick it has had its chance. */
export const REFUSED_MS = 45 * 60_000;
const open = (e: PendingStep | undefined, file: string | undefined, now: number): e is PendingStep =>
  !!e && now - e.at <= PENDING_MS && e.was === (file ?? null) && !!e.sent !== !!e.was;
const refused = (m: MoneyFile, e: PendingStep) => Date.parse(m.built_at) - e.at > REFUSED_MS;

/** The file with the ticks sent from here in it. The same object back when nothing is waiting. */
export function withPendingSteps(m: MoneyFile, map: PendingSteps, now = Date.now()): MoneyFile {
  const list = m.tax?.priorities;
  if (!list?.rows.some((r) => open(map[keyOf(list.year, r.id)], r.sent, now))) return m;
  const rows = list.rows.map((r) => {
    const e = map[keyOf(list.year, r.id)];
    return !open(e, r.sent, now) ? r : refused(m, e) ? { ...r, refused: true } : { ...r, sent: e.sent ?? undefined };
  });
  return { ...m, tax: { ...m.tax, priorities: { ...list, rows } } };
}
export const stepsWaiting = (m: MoneyFile | null, map: PendingSteps, now = Date.now()): boolean => {
  const list = m?.tax?.priorities;
  return !!m && !!list?.rows.some((r) => { const e = map[keyOf(list.year, r.id)]; return open(e, r.sent, now) && !refused(m, e); });
};
/** `shown` is what the screen says now, `today` the day to show. A second tap before the file moves keeps what the file said. */
export function rememberStep(map: PendingSteps, year: number, step: string, shown: string | undefined, done: boolean, today: string, now = Date.now()): PendingSteps {
  const kept = pruneSteps(map, now), key = keyOf(year, step), e = kept[key];
  const was = e && (e.sent ?? undefined) === shown ? e.was : shown ?? null;
  return { ...kept, [key]: { was, sent: done ? (was ?? today) : null, at: now } };
}
export const pruneSteps = (map: PendingSteps, now = Date.now()): PendingSteps =>
  Object.fromEntries(Object.entries(map).filter(([, e]) => now - e.at <= PENDING_MS));
