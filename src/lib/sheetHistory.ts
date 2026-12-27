/* The phone's Back closes the open sheet. Each sheet adds one browser-history step when it opens; Back lands under it and closes it.
   A sheet closed any other way (its ×, a tap outside, a link to another screen) leaves its step behind: if it is on top we step off it,
   and if a page has been opened over it, Back steps past it later. The step keeps the page's own state (Spending's depth), so Spending's
   history works as before. Takes its window as an argument, so node can test it. */

export interface HistoryWindow {
  history: { state: unknown; pushState: (state: unknown, unused: string) => void; back: () => void; scrollRestoration?: "auto" | "manual" };
  addEventListener: (type: "popstate", f: (e: { state: unknown }) => void) => void;
  setTimeout: (f: () => void, ms: number) => unknown;
}
type Step = { sheet?: number; moDepth?: number; moRet?: number } | null;

/** The page's own history state, without a sheet's step: a page pushed as a sheet closes would otherwise be stepped back off. */
export const pageState = (state: unknown): object => { const { sheet: _gone, ...rest } = (state ?? {}) as { sheet?: number }; return rest; };

export function createSheetHistory(w: HistoryWindow) {
  const open: { id: number; close: () => void }[] = [];
  let last = 0, unwinding = false;
  const step = () => w.history.state as Step;
  const has = (id: number) => open.some((s) => s.id === id);
  const push = (id: number) => w.history.pushState({ ...step(), sheet: id }, "");
  const tidy = () => { const id = step()?.sheet; if (id != null && !has(id)) w.history.back(); };
  if ("scrollRestoration" in w.history) w.history.scrollRestoration = "manual";   // stepping back must not move the screen now showing; Spending restores its own places

  w.addEventListener("popstate", (e) => {
    const at = e.state as Step;
    if (unwinding) { if (at?.sheet != null || at?.moDepth || at?.moRet) w.history.back(); else unwinding = false; return; }
    const shut = open.filter((s) => s.id > (at?.sheet ?? 0)).reverse();
    for (const s of shut) s.close();
    w.setTimeout(() => {   // after the screen has caught up
      const still = shut.filter((s) => has(s.id));   // a sheet that stepped back inside itself instead of closing: the next Back is its too
      if (still.length) for (const s of still.reverse()) push(s.id); else tidy();
    }, 0);
  });

  return {
    /** A sheet opened; `close` is what Back does to it. */
    opened(close: () => void): number {
      last = Math.max(last + 1, Date.now());   // higher than any step left from before a reload
      open.push({ id: last, close });
      push(last);
      return last;
    },
    /** The sheet is gone from the screen, however it closed. */
    closed(id: number) {
      const i = open.findIndex((s) => s.id === id);
      if (i >= 0) open.splice(i, 1);
      w.setTimeout(tidy, 0);
    },
    isTop: (id: number) => open[open.length - 1]?.id === id,
    /** A tab was tapped: step off every page and sheet opened before, so Back does not walk through screens that are gone. */
    unwind() { const at = step(); if (at?.sheet != null || at?.moDepth || at?.moRet) { unwinding = true; w.history.back(); } },
  };
}
