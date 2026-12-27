/* How long an edit sent from this phone is shown before the file has it. One rule for categories, plan statuses, tax ticks and the
   outbox: until the desk answers, for as long as the desk could be asleep; once it has taken the edit, only until the file follows. */
/** After the desk took it: long enough for its next file; then the file is believed again. */
export const PENDING_MS = 6 * 3600 * 1000;
/** No answer this long after sending means none is coming: the desk refuses a tap over three days old, and names only its latest answers. */
export const NO_WORD_MS = 4 * 86_400_000;

/** at: tapped. up: it reached Dropbox. ok: the desk took it. */
export interface Sent { at: number; up?: number; ok?: number }
export const stillWaiting = (e: Sent, now: number): boolean => (e.ok != null ? now - e.ok <= PENDING_MS : now - (e.up ?? e.at) <= NO_WORD_MS);
export const keepWaiting = <T extends Sent>(map: Record<string, T>, now: number): Record<string, T> =>
  Object.fromEntries(Object.entries(map).filter(([, e]) => stillWaiting(e, now)));

/** The desk reads the inbox every 15 minutes, so a file built this long after an edit reached Dropbox should have it. Time passing on the
    phone says nothing: the desk may be asleep, or the file on screen an old copy. */
export const CHANCE_MS = 45 * 60_000;
export const hadItsChance = (builtAt: string, up: number): boolean => Date.parse(builtAt) - up > CHANCE_MS;

/** What the outbox learned about an edit: it reached Dropbox, the desk took it, or it will not be applied. */
export type Word = "up" | "ok" | "no";
/** `mine`: is the entry still about that edit, not a later one? The same map back when nothing changes. */
export function hear<T extends Sent>(map: Record<string, T>, key: string, word: Word, mine: (e: T) => boolean, now = Date.now()): Record<string, T> {
  const e = map[key];
  if (!e || !mine(e)) return map;
  if (word !== "no") return { ...map, [key]: { ...e, [word]: now } };
  const { [key]: _gone, ...rest } = map;
  return rest;
}
