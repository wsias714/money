import { useMemo, useSyncExternalStore } from "react";
import { forget, prune, remember, shownFor, type PendingMap, type Shown } from "./lib/recatPending.ts";
import { hear, type Word } from "./lib/waiting.ts";

const KEY = "bm-recat";
const load = (): PendingMap => { try { return prune(JSON.parse(localStorage.getItem(KEY) || "{}") as PendingMap); } catch { return {}; } };
let state: PendingMap = load();
const subs = new Set<() => void>();
const set = (n: PendingMap) => {
  if (n === state) return;
  state = n;
  try { localStorage.setItem(KEY, JSON.stringify(n)); } catch { /* a per-phone convenience only */ }
  subs.forEach((f) => f());
};

/** Remember a category change just sent for a charge, so every screen shows it until the file catches up. */
export const rememberRecat = (id: string, from: [string, string], to: [string, string]) => set(remember(state, id, from, to));
export const forgetRecat = (id: string) => set(forget(state, id));
export const heardRecat = (id: string, category: string, word: Word) => set(hear(state, id, word, (e) => e.to[1] === category));

/** The bucket and category to show for a charge: what was sent from this phone while the file is still behind, else the file's. */
export function usePendingRecat(id: string, bucket: string, category: string): Shown {
  const map = useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => state);
  return useMemo(() => shownFor(map, id, bucket, category), [map, id, bucket, category]);
}
