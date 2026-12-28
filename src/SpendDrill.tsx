/** A category opened: month by month, each month opening to its charges. Used by Home and Spending, so a figure always leads to the same place. */
import { shopName } from "./lib/shopName.ts";
import { Sheet } from "./Chrome.tsx";
import { useDesk } from "./useDesk.ts";
import { usePendingRecat } from "./usePendingRecat.ts";
import type { ListedCharge } from "./lib/chargeIndex.ts";
import type { MoneyFile, SpendWindow } from "./lib/moneyTypes.ts";
import { amountIn } from "./lib/spendView.ts";
import { fmtFull, shortDate } from "./lib/moneyFormat.ts";

const monthName = (ym: string) => new Date(`${ym.slice(0, 7)}-01T00:00:00`).toLocaleDateString("en-US", { month: "short", year: "numeric" });

/** One charge in a list. It opens to its category editor when the desk's charge behind it is known; an adjustment or an unclear one stays plain. */
export function ChargeLine({ c, moneyIn = false }: { c: ListedCharge; moneyIn?: boolean }) {
  const desk = useDesk();
  const hit = desk?.data && desk.find(moneyIn ? { ...c, a: -c.a } : c);
  const shown = usePendingRecat(hit?.i ?? "", hit?.b ?? "", hit?.c ?? "");
  const body = <span className="mo-split"><span className="mo-who"><span className="t">{shopName(c.v).name}</span><span className="meta">{shortDate(c.d)}{shopName(c.v).via ? ` · via ${shopName(c.v).via}` : ""}{shown.pending ? ` · now ${shown.category}, sent` : ""}</span></span><span className="mo-num">{fmtFull(c.a)}{hit ? " ›" : ""}</span></span>;
  return hit ? <button className="mo-row tap" onClick={() => desk!.openCharge(hit)}>{body}</button> : <div className="mo-row">{body}</div>;
}

/** `moneyIn` when the rows are deposits. */
export function Charges({ rows, moneyIn }: { rows: ListedCharge[]; moneyIn?: boolean }) {
  return <>{[...rows].sort((a, b) => b.d.localeCompare(a.d)).map((c, i) => <ChargeLine key={i} c={c} moneyIn={moneyIn} />)}</>;
}

/** The total of these months and what that is a month, above their list. A month still under way is named, since it lowers the average. */
function Trailing({ windows, names }: { windows: SpendWindow[]; names: string[] }) {
  if (windows.length < 2) return null;
  const total = windows.reduce((s, w) => s + names.reduce((t, n) => t + amountIn(w, n), 0), 0), last = windows[windows.length - 1];
  const day = new Date(`${last.to}T00:00:00Z`), partial = new Date(day.getTime() + 86_400_000).getUTCDate() !== 1;
  return <div className="card">
    <div className="mo-split"><span>Last {windows.length} months</span><b className="mo-num">{fmtFull(total)}</b></div>
    <div className="mo-split"><span>A month, on average</span><span className="mo-num">{fmtFull(total / windows.length)}</span></div>
    {partial && <div className="meta">{monthName(last.from)} is counted so far.</div>}
  </div>;
}

/** Months of one or more categories, newest first; each opens to its charges. */
export function MonthList({ windows, names, total: summed }: { windows: SpendWindow[]; names: string[]; total?: boolean }) {
  return <>{summed && <Trailing windows={windows} names={names} />}<div className="card flush">{[...windows].reverse().map((w) => {
    const rows = w.rows.filter((r) => names.includes(r.name)), total = names.reduce((t, n) => t + amountIn(w, n), 0);
    return <details className="mo-month" key={w.from}>
      <summary className="mo-split"><span>{monthName(w.from)}</span><span className="mo-num">{fmtFull(total)} ›</span></summary>
      {rows.length ? <Charges rows={rows.flatMap((r) => r.rows)} /> : <div className="meta p">Nothing this month.</div>}
    </details>;
  })}</div></>;
}

export function CategorySheet({ m, names, title, onClose, children }: { m: MoneyFile; names: string[]; title: string; onClose: () => void; children?: React.ReactNode }) {
  const data = m.savings_review?.composition?.months;
  return <Sheet title={title} onClose={onClose}>
    {children}
    {data && <><Trailing windows={[...data.prior, ...data.current].slice(-12)} names={names} /><h2>{data.year}<small>tap a month for its charges</small></h2><MonthList windows={data.current} names={names} />
      <h2>{data.year - 1}</h2><MonthList windows={data.prior} names={names} /></>}
  </Sheet>;
}
