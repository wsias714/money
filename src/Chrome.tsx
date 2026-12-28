/* The frame the mock draws: a screen title row ("Through Dec 3" on the right) and the bottom tab bar with icons and a badge. */
import { useEffect, useRef } from "react";
import type { ReactNode } from "react";
import { createSheetHistory } from "./lib/sheetHistory.ts";

export const sheets = createSheetHistory(window);

export type Tab = "overview" | "spending" | "assets" | "plan" | "activity";

const ICON: Record<Tab, ReactNode> = {
  overview: <path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  spending: <path d="M5 20V10M12 20V4M19 20v-7" />,
  assets: <path d="M3 17l6-6 4 4 8-9M15 6h6v6" />,
  plan: <><path d="M3 19h18M3 15c4 0 4-8 8-8" /><path d="M11 7c4 0 4 6 10 2" strokeDasharray="3 3" /></>,
  activity: <path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" />,
};
export const RefreshIcon = () => <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.6-5.9M20 4v5h-5" /></svg>;
export const SearchIcon = () => <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></svg>;
export const GearIcon = () => <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3h0a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5h0a1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8v0a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></svg>;
export const TABS: [Tab, string][] = [["overview", "Home"], ["activity", "Activity"], ["spending", "Spending"], ["plan", "Plan"], ["assets", "Wealth"]];

export function TabBar({ tab, onPick, badge = {} }: { tab: Tab; onPick: (t: Tab) => void; badge?: Partial<Record<Tab, number>> }) {
  return <nav className="tabbar" aria-label="Money sections"><div className="in">
    {TABS.map(([k, label]) => <button key={k} aria-current={tab === k ? "page" : undefined} onClick={() => onPick(k)}>
      <svg viewBox="0 0 24 24" aria-hidden="true">{ICON[k]}</svg>{label}
      {badge[k] ? <span className="badge" aria-label={`${badge[k]} to review`}>{badge[k]}</span> : null}
    </button>)}
  </div></nav>;
}

/** Screen title with the data date on the right and the small refresh and settings buttons. */
export function Title({ title, right, onSearch, onRefresh, onSettings }: { title: string; right?: string; onSearch?: () => void; onRefresh?: () => void; onSettings?: () => void }) {
  return <div className="title">
    <h1>{title}</h1>
    <div className="r">{right}
      {onSearch && <button className="icon" onClick={onSearch} aria-label="Search every charge"><SearchIcon /></button>}
      {onRefresh && <button className="icon" onClick={onRefresh} aria-label="Refresh"><RefreshIcon /></button>}
      {onSettings && <button className="icon" onClick={onSettings} aria-label="Settings"><GearIcon /></button>}
    </div>
  </div>;
}

/** Where a tap goes: a tab, optionally a Plan view or a spending category. */
export type Go = { tab: Tab; sub?: "spend" | "bal" | "tax" | "mix" | "out" | "nw" | "proj" | "inc"; view?: "bs" | "inv" | "proj" | "mix"; cat?: string; vendor?: string; flow?: "flow" | "invest" | "rate"; month?: string; seg?: "review" | "all"; bills?: boolean };

/** A bottom sheet for a drill-down. The phone's Back, a tap outside or Escape closes it. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });
  useEffect(() => {
    const id = sheets.opened(() => close.current());
    const k = (e: KeyboardEvent) => { if (e.key === "Escape" && sheets.isTop(id)) close.current(); };
    window.addEventListener("keydown", k);
    return () => { window.removeEventListener("keydown", k); sheets.closed(id); };
  }, []);
  return <div className="scrim" onClick={onClose}>
    <div className="sheet" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
      <div className="sheet-head"><h2>{title}</h2><button className="icon" onClick={onClose} aria-label="Close">×</button></div>
      {children}
    </div>
  </div>;
}
