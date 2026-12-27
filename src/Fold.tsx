import type { ReactNode } from "react";

/** How a figure is worked out, behind a "?". The first view carries the figures, not the method. */
export function Why({ children }: { children: ReactNode }) {
  return <details className="why"><summary aria-label="How this works">?</summary><div>{children}</div></details>;
}

/** A section folded to one line: its name, and the figure worth seeing without opening it. */
export function Fold({ title, sub, open, children }: { title: string; sub?: ReactNode; open?: boolean; children: ReactNode }) {
  return <details className="more mp-fold" open={open}><summary><span>{title}{sub && <small className="meta block">{sub}</small>}</span></summary><div className="mp-foldin">{children}</div></details>;
}
