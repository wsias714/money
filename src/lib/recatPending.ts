/* A category change sent from this phone and not yet in the file. The desk applies an edit within about 15 minutes and the file
   follows after that, so until then the screens would keep showing the old category. This remembers what was sent, per charge,
   and says what to show meanwhile. Pure and storage-free: the hook in usePendingRecat.ts keeps the map in localStorage. */

export type PendingRecat = { from: [string, string]; to: [string, string]; at: number };
export type PendingMap = Record<string, PendingRecat>;

/** Long enough for the desk and the next mirror; after that the file is believed again. */
export const PENDING_MS = 6 * 3600 * 1000;

export type Shown = { bucket: string; category: string; pending: boolean };

/** What to show for a charge: the sent category while the file still has the old one, otherwise the file's own. */
export function shownFor(map: PendingMap, id: string, bucket: string, category: string, now = Date.now()): Shown {
  const e = id ? map[id] : undefined;
  const file: Shown = { bucket, category, pending: false };
  if (!e || now - e.at > PENDING_MS) return file;
  // the file still has what it had when the change was sent: show the change
  if (bucket === e.from[0] && category === e.from[1] && !(bucket === e.to[0] && category === e.to[1])) return { bucket: e.to[0], category: e.to[1], pending: true };
  return file;   // the file caught up, or the desk set something else: the file wins
}

export const remember = (map: PendingMap, id: string, from: [string, string], to: [string, string], now = Date.now()): PendingMap =>
  id ? { ...prune(map, now), [id]: { from, to, at: now } } : map;

export const forget = (map: PendingMap, id: string): PendingMap => {
  if (!(id in map)) return map;
  const { [id]: _gone, ...rest } = map;
  return rest;
};

export const prune = (map: PendingMap, now = Date.now()): PendingMap =>
  Object.fromEntries(Object.entries(map).filter(([, e]) => now - e.at <= PENDING_MS));
