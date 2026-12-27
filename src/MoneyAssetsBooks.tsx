/* The rental property's books and what each business paid the household: moved here from the old Invest screen (12-20), under the balance sheet where the
   property and the businesses sit. Same figures as the desk's rental books; the businesses are totals only. */
import { useState } from "react";
import type { MoneyFile } from "./lib/moneyTypes.ts";
import { fmtFull, fmtK } from "./lib/moneyFormat.ts";
import { ChargeLine } from "./SpendDrill.tsx";
import { Bar } from "./MoneyOverview.tsx";
import type { Go } from "./Chrome.tsx";
import { Sheet } from "./Chrome.tsx";
import { Why } from "./Fold.tsx";

const monthName = (ym: string) => new Date(`${ym}-01T00:00:00`).toLocaleDateString("en-US", { month: "short" });

/** A business, by what it paid the household each month (the household's own view of it; the business's books stay in its app). */
function BusinessSheet({ b, m, onClose, onGo }: { b: MoneyFile["businesses"][number]; m: MoneyFile; onClose: () => void; onGo: (g: Go) => void }) {
  const key = /ncpt/i.test(b.name) ? "ncpt" : /awt/i.test(b.name) ? "awt" : null;
  const rows = (m.monthly ?? []).map((r) => ({ month: r.month, v: key ? r[key] : 0 }));
  const max = Math.max(1, ...rows.map((r) => r.v));
  const label = (ym: string) => new Date(`${ym}-01T00:00:00`).toLocaleDateString("en-US", { month: "long", year: "numeric" });
  return <Sheet title={b.name} onClose={onClose}>
    <div className="card flush">
      <div className="mo-row"><span className="t">Net cash flow, year to date</span><span className="mo-num">{fmtFull(b.ytd_net)}</span></div>
      <div className="mo-row"><span className="t">Net cash flow, last 12 months</span><b className="mo-num">{fmtFull(b.net_cash_flow_12m)}</b></div>
    </div>
    {key && rows.length > 0 && <><h2>{key === "ncpt" ? "Paid to the household" : "Rental, net to the household"}<small>tap a month</small></h2>
      <div className="card flush">{rows.map((r) => <button key={r.month} className="mo-step tap" onClick={() => { onClose(); onGo({ tab: "spending", flow: "flow", month: r.month }); }} aria-label={`${label(r.month)}: ${fmtFull(r.v)}. Open the month`}>
        <div className="mo-split"><span>{label(r.month)}</span><span className="mo-num">{fmtFull(r.v)}</span></div>
        <Bar value={r.v} max={max} label={`${label(r.month)} ${fmtFull(r.v)}`} /></button>)}</div></>}
    <Why>{key === "ncpt" ? "Totals only: the practice's transactions stay in the NCPT accounting app." : "Defined by the AWT books: rent less costs, mortgage interest only, property tax spread over the year, capital items depreciated."}</Why>
  </Sheet>;
}

function Businesses({ m, go }: { m: MoneyFile; go?: (g: Go) => void }) {
  const [biz, setBiz] = useState<MoneyFile["businesses"][number] | null>(null);
  if (!m.businesses.length) return null;
  return <>
    <h2>Businesses<small>totals only</small></h2>
    <div className="card flush">{m.businesses.map((b) => <button className="mo-row tap" key={b.name} onClick={() => setBiz(b)} aria-label={`${b.name}: year to date ${fmtK(b.ytd_net)}, 12 months ${fmtK(b.net_cash_flow_12m)}. Open`}>
      <span className="mo-split"><span><span className="t">{b.name}</span><span className="meta"> · year to date {fmtK(b.ytd_net)}</span></span>
      <span className="mo-num">{fmtK(b.net_cash_flow_12m)}<span className="meta"> 12 mo</span></span></span>
    </button>)}</div>
    {biz && <BusinessSheet b={biz} m={m} onClose={() => setBiz(null)} onGo={(g) => go?.(g)} />}
  </>;
}

type RentalYear = NonNullable<MoneyFile["rental_books"]>["years"][number];
/** One month's payments on the income or the expense side, from the year's categories (so adjustments stay with their own side). */
const monthRows = (yr: RentalYear, month: string, income: boolean) => Object.entries(yr.categories)
  .filter(([k]) => (k === "Rents" || k === "Other income") === income)
  .flatMap(([, c]) => c.rows.filter((r) => r.d.startsWith(month)));

/** The rental property's accounting by year, and the businesses. */
export function Books({ m, go }: { m: MoneyFile; go?: (g: Go) => void }) {
  const [rental, setRental] = useState(false);
  const [rentalDetail, setRentalDetail] = useState<{ title: string; rows: { d: string; v: string; a: number }[] } | null>(null);
  return <>
    {m.rental_books && m.rental_books.years.length > 0 && <>
      <button className="mo-tap-card" onClick={() => setRental(true)} aria-label="Rental property accounting. Open">
        <div className="card"><div className="mo-split"><b>Rental property books</b><span className="meta">{m.rental_books.years.map((y) => y.year).join(" · ")} ›</span></div>
          <div className="meta">Income, expenses and net by year</div></div>
      </button>
      {rental && (() => {
        const open = (title: string, rows: { d: string; v: string; a: number }[]) => setRentalDetail({ title, rows });
        return <Sheet title="Rental property" onClose={() => setRental(false)}>
          <div className="card flush">
            {[...m.rental_books!.years].reverse().map((yr) => <section key={yr.year}>
              <h3>{yr.year}</h3>
              <button className="mo-row tap" onClick={() => open(`${yr.year} · Income`, Object.entries(yr.categories).filter(([k]) => k === "Rents" || k === "Other income").flatMap(([, c]) => c.rows))}><span className="mo-split"><span className="t">Income</span><b className="mo-num">{fmtFull(yr.income)}</b></span></button>
              <button className="mo-row tap" onClick={() => open(`${yr.year} · Expenses`, Object.entries(yr.categories).filter(([k]) => k !== "Rents" && k !== "Other income").flatMap(([, c]) => c.rows))}><span className="mo-split"><span className="t">Expenses</span><b className="mo-num">{fmtFull(yr.expenses)}</b></span></button>
              <button className="mo-row tap" onClick={() => open(`${yr.year} · Net`, yr.months.flatMap((mo) => mo.net_rows))}><span className="mo-split"><span className="t">Net</span><b className="mo-num">{fmtFull(yr.net)}</b></span></button>
              {Object.entries(yr.categories).map(([name, c]) => <button key={name} className="mo-row tap" onClick={() => open(`${yr.year} · ${name}`, c.rows)}>
                <span className="mo-split"><span className="t">{name}</span><span className="mo-num">{fmtFull(c.amount)} ›</span></span></button>)}
              <h3>By month</h3>
              {yr.months.map((mo) => <div key={mo.month} className="mo-step">
                <div className="mo-split"><b>{monthName(mo.month)}</b><button className="lnk" onClick={() => open(`${mo.month} · Net`, mo.net_rows)}>Net {fmtFull(mo.net)} ›</button></div>
                <div className="mo-split"><button className="lnk" onClick={() => open(`${mo.month} · Income`, monthRows(yr, mo.month, true))}>Income {fmtFull(mo.income)} ›</button>
                  <button className="lnk" onClick={() => open(`${mo.month} · Expenses`, monthRows(yr, mo.month, false))}>Expenses {fmtFull(mo.expenses)} ›</button></div>
              </div>)}
            </section>)}
            <Why>Same figures as the desk's rental books: mortgage interest without principal, property tax and capital costs spread by month.</Why>
          </div>
          {rentalDetail && <Sheet title={rentalDetail.title} onClose={() => setRentalDetail(null)}>
            <div className="card flush">
              {rentalDetail.rows.map((r, i) => <ChargeLine key={`${r.d}-${i}`} c={{ ...r, bucket: "AWT" }} moneyIn={rentalDetail.title.endsWith("Net")} />)}
              <div className="mo-row"><b>Total</b><b className="mo-num">{fmtFull(rentalDetail.rows.reduce((s, r) => s + r.a, 0))}</b></div>
            </div>
          </Sheet>}
        </Sheet>;
      })()}
    </>}
    <Businesses m={m} go={go} />
  </>;
}
