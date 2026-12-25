/** The one confirmation bar, fixed above the tab bar (and over an open sheet), so "saved" and its Undo are seen without scrolling. */
import { useEffect, useState, useSyncExternalStore } from "react";

/** `undo` puts it back and resolves to "" or to why it could not. */
interface Toast { text: string; undo?: () => Promise<string>; n: number }
let now: Toast | null = null, count = 0;
const subs = new Set<() => void>();
const set = (t: Toast | null) => { now = t; subs.forEach((f) => f()); };
export const toast = (text: string, undo?: Toast["undo"]) => set({ text, undo, n: ++count });

const SHOWN_MS = 12_000, PLAIN_MS = 4_000;

export function ToastBar() {
  const t = useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => now);
  const [busy, setBusy] = useState(0);   // the toast whose Undo is under way
  useEffect(() => {
    if (!t || busy === t.n) return;
    const id = setTimeout(() => { if (now === t) set(null); }, t.undo ? SHOWN_MS : PLAIN_MS);
    return () => clearTimeout(id);
  }, [t, busy]);
  const undo = async (x: Toast) => {
    setBusy(x.n);
    const message = await x.undo!();
    setBusy(0);
    if (now === x) { if (message) toast(message, x.undo); else toast("Undone."); }
  };
  return <div className="toast-at" role="status">{t && <div className="toast" key={t.n}>
    <span>{t.text}</span>
    {t.undo && <button disabled={busy === t.n} onClick={() => void undo(t)}>Undo</button>}
    <button className="x" onClick={() => set(null)} aria-label="Dismiss">×</button>
  </div>}</div>;
}
