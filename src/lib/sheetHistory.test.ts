import test from "node:test";
import assert from "node:assert/strict";
import { createSheetHistory } from "./sheetHistory.ts";

/** A browser history good enough for this: back() lands later, as in a browser. */
function browser() {
  const steps: unknown[] = [null];
  let at = 0;
  const pops: ((e: { state: unknown }) => void)[] = [];
  const queue: (() => void)[] = [];
  const back = () => { queue.push(() => { if (at > 0) { at -= 1; pops.forEach((f) => f({ state: steps[at] })); } }); };
  const w = { history: { get state() { return steps[at]; }, pushState: (s: unknown) => { steps.splice(at + 1); steps.push(s); at += 1; }, back },
    addEventListener: (_: "popstate", f: (e: { state: unknown }) => void) => { pops.push(f); }, setTimeout: (f: () => void) => queue.push(f) };
  const settle = () => { while (queue.length) queue.shift()!(); };
  return { w, settle, back: () => { back(); settle(); }, depth: () => at, state: () => steps[at] };
}
/** A sheet as the screen holds one: closing it takes it off the screen. */
const sheetOn = (h: ReturnType<typeof createSheetHistory>) => {
  const s = { shown: true, id: 0, close: () => { if (s.shown) { s.shown = false; h.closed(s.id); } } };
  s.id = h.opened(s.close);
  return s;
};

test("Back closes the top sheet only, then the one under it", () => {
  const b = browser(), h = createSheetHistory(b.w), one = sheetOn(h), two = sheetOn(h);
  assert.equal(h.isTop(two.id), true);
  b.back();
  assert.deepEqual([one.shown, two.shown, b.depth()], [true, false, 1]);
  b.back();
  assert.deepEqual([one.shown, b.depth()], [false, 0]);
});

test("a sheet closed by its button leaves no step behind", () => {
  const b = browser(), h = createSheetHistory(b.w), one = sheetOn(h), two = sheetOn(h);
  two.close(); b.settle();
  assert.deepEqual([one.shown, b.depth()], [true, 1]);
  one.close(); b.settle();
  assert.equal(b.depth(), 0);
});

test("a page opened from a sheet: one Back leaves the page and skips the closed sheet", () => {
  const b = browser();
  b.w.history.pushState({ moDepth: 1 });
  const h = createSheetHistory(b.w), s = sheetOn(h);
  assert.equal((b.state() as { moDepth: number }).moDepth, 1);   // Spending's own depth rides along
  s.close();
  b.w.history.pushState({ moDepth: 2 });
  b.settle();
  assert.deepEqual(b.state(), { moDepth: 2 });
  b.back();
  assert.deepEqual([b.state(), b.depth()], [{ moDepth: 1 }, 1]);
});

test("one sheet swapped for another: Back closes the second and ends where the first began", () => {
  const b = browser(), h = createSheetHistory(b.w), one = sheetOn(h);
  one.close();
  const two = sheetOn(h);
  b.settle();
  b.back();
  assert.deepEqual([two.shown, b.depth()], [false, 0]);
});

test("a sheet that steps back inside itself still gets the next Back", () => {
  const b = browser(), h = createSheetHistory(b.w);
  let backs = 0;
  h.opened(() => { backs += 1; });
  b.back(); b.back();
  assert.deepEqual([backs, b.depth()], [2, 1]);
});

test("tapping a tab steps off every page behind", () => {
  const b = browser(), h = createSheetHistory(b.w);
  b.w.history.pushState({ moDepth: 1 }); b.w.history.pushState({ moDepth: 2 });
  h.unwind(); b.settle();
  assert.equal(b.depth(), 0);
  const s = sheetOn(h); b.back();
  assert.equal(s.shown, false);
});
