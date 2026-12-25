import { useMemo, useRef, useState } from "react";
import type { Sender } from "./Answer.tsx";
import type { Money } from "./lib/snapshot.ts";
import { moneyOk } from "./lib/inbox.ts";
import { addCleared, clearing, dropCleared, loadCleared, reviewCards, reviewItems, saveCleared, settledBy } from "./lib/review.ts";
import type { Cleared, ReviewCard, Today } from "./lib/review.ts";

export interface Undoable { sent: Promise<string>; undo: () => Promise<string> }
export interface Review {
  cards: ReviewCard[];
  /** Take these items off the list now, and tell the desk which merchants are ordinary. `sent` says whether the desk got it. */
  clear: (items: Today[]) => Undoable;
  /** What acting on a charge (a category, a group, a note, a bill) clears; null when it was not in the list. */
  settle: (id: string, merchant: string) => Undoable | null;
}

/** The review list, held once for every screen, so clearing a charge anywhere takes it off everywhere. */
export function useReview(data: Money | undefined, send: Sender): Review {
  const [cleared, setCleared] = useState<Cleared>(loadCleared);
  const queue = useRef<Promise<unknown>>(Promise.resolve());   // one upload at a time: Dropbox refuses many at once, and an Undo must follow what it undoes
  const items = useMemo(() => reviewItems(data, cleared), [data, cleared]);
  const cards = useMemo(() => reviewCards(items), [items]);
  const tell = (merchants: string[], normal: boolean): Promise<{ failed: string; done: string[] }> => {
    const run = queue.current.then(async () => {
      const done: string[] = [];
      for (const m of merchants) {
        const failed = await send(moneyOk(m, normal));
        if (failed) return { failed, done };
        done.push(m);
      }
      return { failed: "", done };
    });
    queue.current = run.catch(() => undefined);
    return run;
  };
  const clear = (list: Today[]): Undoable => {
    const what = clearing(list);
    setCleared((c) => saveCleared(addCleared(c, what)));
    const told = tell(what.merchants, true);
    return {
      sent: told.then((r) => r.failed),
      undo: async () => {
        setCleared((c) => saveCleared(dropCleared(c, what)));
        return told.then((r) => tell(r.done, false)).then((r) => r.failed);
      },
    };
  };
  const settle = (id: string, merchant: string) => { const list = settledBy(items, id, merchant); return list.length ? clear(list) : null; };
  return { cards, clear, settle };
}
