/** Spending opens here: one month by category, with arrows to the months before. */
import { useState } from "react";
import "./moneyScreens.css";
import { Sheet } from "./Chrome.tsx";
import type { MoneyFile } from "./lib/moneyTypes.ts";
import { monthCategories, monthView, spendMonths, type MonthCategory } from "./lib/spendView.ts";
import MonthRuler from "./MonthRuler.tsx";
import "./pictures.css";
import { Charges, MonthList } from "./SpendDrill.tsx";
import { Bar } from "./MoneyOverview.tsx";
import { fmtFull, fmtK } from "./lib/moneyFormat.ts";

const nameOf = (ym: string) => new Date(`${ym}-01T00:00:00`).toLocaleDateString("en-US", { month: "long", year: "numeric" });
/** "$60 left", "$110 over"; within $25 is on the mark. */
const gap = (c: { spent: number; target: number | null }) => c.target == null ? "" : c.spent - c.target > 25 ? `${fmtK(c.spent - c.target)} over` : c.target - c.spent > 25 ? `${fmtK(c.target - c.spent)} left` : "on the mark";

export function SpendMonth({ m, at, setAt }: { m: MoneyFile; at: number; setAt: (i: number) => void }) {
  const [open, setOpen] = useState<MonthCategory | null>(null), [quiet, setQuiet] = useState(false);
  const count = spendMonths(m).length, v = monthCategories(m, at, m.plan.budgets);
  if (!v) return <div className="empty">No month by month figures yet.</div>;
  const over = v.target != null && v.spent > v.target;
  const rows = v.categories.filter((c) => quiet || Math.abs(c.spent) >= 1), none = v.categories.length - v.categories.filter((c) => Math.abs(c.spent) >= 1).length;
  const live = v.open ? monthView(m, m.plan.budgets) : null;   // the month in progress: the very bar and words Home shows
  // over first, on the mark next, under last; one scale either side of the mark, so a small gap looks small
  const diffOf = (c: MonthCategory) => (c.expected == null ? 0 : c.spent - c.expected);
  const sorted = [...rows].sort((a, b) => diffOf(b) - diffOf(a) || b.spent - a.spent), far = Math.max(100, ...rows.map((c) => Math.abs(diffOf(c))));
  const words = (c: MonthCategory) => { const d = diffOf(c); return c.expected == null ? "" : d > 25 ? `${fmtK(d)} over` : d < -25 ? `${fmtK(-d)} under` : "on the mark"; };
  return <>
    <div className="sp-step">
      <button className="icon" aria-label="The month before" disabled={at === 0} onClick={() => setAt(at - 1)}>‹</button>
      <b aria-live="polite">{nameOf(v.month)}</b>
      <button className="icon" aria-label="The next month" disabled={at === count - 1} onClick={() => setAt(at + 1)}>›</button>
    </div>
    <div className="card">
      {live ? <MonthRuler v={live} /> : <>
        <span className="mo-split"><b className="mo-rate">{fmtK(v.spent)}</b>{v.target != null && <span className={`chip ${over ? "warn" : "ok"}`}>{gap(v)}</span>}</span>
        {v.target != null && <Bar value={v.spent} max={Math.max(v.target, v.spent)} ticks={[v.target]} tone={over ? "warn" : ""} label={`${fmtK(v.spent)} of ${fmtK(v.target)}`} />}
        <span className="meta">{v.target != null ? `The mark is ${v.against}: ${fmtK(v.target)}.` : "Nothing earlier to compare with."}</span>
      </>}
    </div>
    <div className="card flush">
      {v.target != null && <div className="gd-head" aria-hidden="true"><span>‹ under</span><span>{v.open ? "usual by now" : "usual"}</span><span>over ›</span></div>}
      {sorted.map((c) => {
        const d = diffOf(c), x = 50 + (d / far) * 46, tone = d > 25 ? "gd-over" : d < -25 ? "gd-under" : "gd-even";
        return <button className="gd-row" key={c.name} onClick={() => setOpen(c)} aria-label={`${c.name}: ${fmtFull(c.spent)}${words(c) ? `, ${words(c)}` : ""}. Open`}>
          <span className="mo-split"><span>{c.name} <small className="meta">{fmtK(c.spent)}</small></span><small className={tone}>{words(c)}</small></span>
          {c.expected != null && <span className={`gd-axis ${tone}`} aria-hidden="true">
            <span className="gd-mid" /><span className="gd-stem" style={{ left: `${Math.min(50, x)}%`, width: `${Math.abs(x - 50)}%` }} /><span className="gd-dot" style={{ left: `${x}%` }} />
          </span>}
        </button>;
      })}
      {none > 0 && <button className="gd-row meta" aria-expanded={quiet} onClick={() => setQuiet(!quiet)}>{quiet ? "Hide those with nothing spent" : `${none} with nothing spent ${v.open ? "yet" : ""}`}</button>}
    </div>
    {open && <Sheet title={`${open.name}, ${fmtFull(open.spent)}`} onClose={() => setOpen(null)}>
      <h2>{nameOf(v.month)}</h2>
      <div className="card flush">{open.rows.length ? <Charges rows={open.rows} /> : <div className="meta p">No charges this month.</div>}</div>
      <h2>Month by month<small>tap one for its charges</small></h2>
      <MonthList windows={spendMonths(m).slice(-12)} names={[open.name]} total />
    </Sheet>}
  </>;
}
