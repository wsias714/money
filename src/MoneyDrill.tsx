import { shopName } from "./lib/shopName.ts";
import { useMemo, useState } from "react";
import type { Sender } from "./Answer.tsx";
import { ChargeEditor } from "./MoneyActivity.tsx";
import { ChargeLine } from "./SpendDrill.tsx";
import { usePendingRecat } from "./usePendingRecat.ts";
import type { ChargeRow } from "./MoneyActivity.tsx";
import type { Charge, MoneyFile, VendorTotal } from "./lib/moneyTypes.ts";
import type { Money } from "./lib/snapshot.ts";
import { fmtFull, fmtK, shortDate } from "./lib/moneyFormat.ts";
import { amountText, chargeCount, deskMonth, refundNote, groupByMonth, mixKey, mixOf, mon3, monthName, monthsThrough, needCharges, seriesOf, vendorCharges, vendorsOf } from "./lib/moneyCharges.ts";
import type { VendorRow } from "./lib/moneyCharges.ts";

/** Category and vendor pages for Spending (Wade 12-08: a normal scrolling page, not a pop-up). Everything is worked out from spend.charges. */

/** Twelve full months and the month so far as tappable bars. Tap a month to see its charges (the page lists them under the chart); tap it again to clear. */
export function MonthBars({ vals, months, label, partial, selMonth, setSelMonth }: { vals: number[]; months: string[]; label: string; partial: boolean; selMonth: string | null; setSelMonth: (ym: string | null) => void }) {
  const found = selMonth ? months.indexOf(selMonth) : -1;
  const sel = found >= 0 ? found : null;
  const top = Math.max(1, ...vals);
  const full = partial ? vals.slice(0, -1) : vals;
  const avg = full.length ? full.reduce((a, b) => a + b, 0) / full.length : 0;
  const last = vals.length - 1;
  return <div className="card mo-chartcard">
    <div className="mo-readout">
      {sel == null
        ? <span><b>{fmtFull(full.reduce((a, b) => a + b, 0))}</b> <span className="meta">last 12 months</span></span>
        : <span><b>{fmtFull(vals[sel] ?? 0)}</b> <span className="meta">{monthName(months[sel] ?? "")}{partial && sel === last ? " so far" : ""}</span></span>}
      <span className="meta">avg {fmtFull(avg)}/mo</span>
    </div>
    <div className="mo-cols" role="group" aria-label={`${label} by month. Tap a month to list its charges. Highest ${fmtFull(top)}`}>
      {vals.map((v, j) => <button key={months[j] ?? j} className={`mo-col${j === sel ? " on" : ""}${sel != null && j !== sel ? " dim" : ""}${partial && j === last ? " part" : ""}`}
        aria-pressed={j === sel} aria-label={`${monthName(months[j] ?? "")}: ${fmtFull(v)}. Show its charges`} onClick={() => setSelMonth(j === sel ? null : months[j])}>
        <span className="mo-colbar"><i data-h={v > 0 ? Math.max(2, Math.round((v / top) * 100)) : 0} /></span>
        <span className="mo-colm">{mon3(months[j] ?? "").slice(0, 3)}</span>
      </button>)}
    </div>
    <div className="mo-split meta"><span>{sel == null ? "Tap a month to see its charges" : "Tap it again to clear"}</span><span>{partial ? "last bar: month so far" : ""}</span></div>
  </div>;
}

/** What these charges were, by ledger category over the last 12 months. Tap a row to narrow the page to it; tap it again to clear. */
function Mix({ charges, months, sel, setSel }: { charges: Charge[]; months: string[]; sel: string | null; setSel: (n: string | null) => void }) {
  const rows = useMemo(() => mixOf(charges, months), [charges, months]);
  if (rows.length < 2) return null;
  const top = Math.max(...rows.map((r) => r.share), 0.01);
  return <>
    <h2>Category mix<span className="meta"> last 12 months</span></h2>
    <div className="card flush">{rows.map((r) => {
      const on = sel === r.name;
      return <button key={r.name} className={`mo-row tap mo-mix${on ? " on" : ""}${sel && !on ? " dim" : ""}`} aria-pressed={on} disabled={r.name === "Other"}
        aria-label={`${r.name}: ${fmtFull(r.total)}, ${Math.round(r.share * 100)} percent. ${on ? "Clear filter" : "Show only these charges"}`} onClick={() => setSel(on ? null : r.name)}>
        <span className="mo-split"><span className="t">{r.name}<span className="meta"> · {r.count} charge{r.count === 1 ? "" : "s"}</span></span><span className="mo-num">{fmtFull(r.total)}<small> {Math.round(r.share * 100)}%</small></span></span>
        <span className="mo-mixbar"><i data-w={Math.max(1, Math.round((r.share / top) * 100))} /></span>
      </button>;
    })}</div>
    {charges.some((c) => c.m) && <p className="note">Amazon charges are sorted by what was in the order (read from the order emails and your export), not by the ledger category.</p>}
    {sel && <p className="note"><button className="chip" onClick={() => setSel(null)}>Showing only {sel} ×</button> Month bars, vendors and charges below are narrowed to it.</p>}
  </>;
}

/** The vendors behind a page. Top 8, then the rest folded. */
function VendorList({ rows, open }: { rows: VendorRow[]; open: (name: string) => void }) {
  const one = (v: VendorRow) => <button key={v.name} className="mo-row tap" onClick={() => open(v.name)} aria-label={`${shopName(v.name).name}: details`}>
    <span className="mo-split"><span className="t">{shopName(v.name).name}<span className="meta"> · {v.count} charge{v.count === 1 ? "" : "s"}</span></span><span className="mo-num">{fmtK(v.n12)}<small> {fmtK(v.n3)}/mo now</small></span></span></button>;
  return <>
    <div className="card flush">{rows.slice(0, 8).map(one)}</div>
    {rows.length > 8 && <details className="more"><summary>All vendors ({rows.length})</summary><div className="card flush">{rows.slice(8).map(one)}</div></details>}
  </>;
}

/** Every charge, grouped by month with the month's total. `title` and `meta` are the two bits of text on a row; `open` makes a row tappable. */
function ChargeHistory({ charges, title, meta, open, filterable }: { charges: Charge[]; title: (c: Charge) => string; meta: (c: Charge) => string; open?: (c: Charge) => void; filterable?: boolean }) {
  const [q, setQ] = useState("");
  const [shown, setShown] = useState(40);
  const list = useMemo(() => { const n = q.trim().toLowerCase(); return n ? charges.filter((c) => c.v.toLowerCase().includes(n)) : charges; }, [charges, q]);
  const totals = useMemo(() => new Map(groupByMonth(list).map((g) => [g.month, g.total])), [list]);   // a month's total is the whole month, not just the rows shown
  const groups = groupByMonth(list.slice(0, shown));
  return <>
    {filterable && <input className="search" type="search" value={q} onChange={(e) => { setQ(e.target.value); setShown(40); }} placeholder="Filter charges by vendor" aria-label="Filter charges by vendor" autoCapitalize="off" autoCorrect="off" spellCheck={false} />}
    {groups.map((g) => <div key={g.month}>
      <div className="mo-mh"><span>{monthName(g.month)}</span><span>{fmtFull(totals.get(g.month) ?? g.total)}</span></div>
      <div className="card flush">{g.rows.map((c, i) => {
        const body = <span className="mo-split"><span className="t">{title(c)}<span className="meta">{meta(c)}{refundNote(c)}</span></span><span className="mo-num">{amountText(c)}</span></span>;
        return open ? <button key={`${c.d}-${i}`} className="mo-row tap" onClick={() => open(c)}>{body}</button> : <div className="mo-row" key={`${c.d}-${i}`}>{body}</div>;
      })}</div>
    </div>)}
    {list.length === 0 && <div className="empty">No charges{q ? " match" : ""}.</div>}
    {list.length > shown && <button className="btn mo-more" onClick={() => setShown(shown + 60)}>Show 60 more ({list.length - shown} left)</button>}
  </>;
}

/** The charges of the month picked on the bars, right under the chart. */
function MonthCharges({ charges, month, title, meta, open, clear }: { charges: Charge[]; month: string; title: (c: Charge) => string; meta: (c: Charge) => string; open?: (c: Charge) => void; clear: () => void }) {
  const rows = charges.filter((c) => c.d.startsWith(month));
  const total = rows.reduce((a, c) => a + c.a, 0);
  return <>
    <div className="mo-mh"><span>{monthName(month)}<span className="meta"> · {chargeCount(rows)} charge{chargeCount(rows) === 1 ? "" : "s"}</span></span><span>{fmtFull(total)}</span></div>
    {rows.length ? <div className="card flush">{rows.map((c, i) => {
      const body = <span className="mo-split"><span className="t">{title(c)}<span className="meta">{meta(c)}{refundNote(c)}</span></span><span className="mo-num">{amountText(c)}</span></span>;
      return open ? <button key={`${c.d}-${i}`} className="mo-row tap" onClick={() => open(c)}>{body}</button> : <div className="mo-row" key={`${c.d}-${i}`}>{body}</div>;
    })}</div> : <div className="empty">No charges that month.</div>}
    <button className="btn mo-more" onClick={clear}>Show all months</button>
  </>;
}

/** A charge opened from a list, as a normal scrolling page: the same editor as Activity (category, group, note), for a charge of any age, plus a way on to its vendor or category. */
export function ChargePage({ c, data, send, can, vendor, line, onSaved }: { c: Charge; data: Money; send: Sender; can: boolean; vendor?: () => void; line?: { label: string; go: () => void }; onSaved?: () => void }) {
  const row: ChargeRow = { id: c.i ?? "", date: c.d, merchant: c.v, amount: -(c.a + (c.r ?? 0)), bucket: c.b ?? "Personal", category: c.c ?? "" };
  const shown = usePendingRecat(row.id, row.bucket, row.category);   // a change sent from this phone shows until the desk has applied it
  return <>
    <div className="card flush">
      <div className="mo-row"><span className="t">{shortDate(c.d)}{refundNote(c)}{shopName(c.v).via ? ` · via ${shopName(c.v).via}` : ""}</span><span className="mo-num">{amountText(c)}</span></div>
      {shopName(c.v).name !== c.v && <div className="mo-row"><span className="meta">Bank text: {c.v}</span></div>}
      <div className="mo-row"><span className="t">{shown.bucket || shown.category ? `${shown.bucket} / ${shown.category || "–"}` : "Category not on this phone. Pick one below to set it."}{shown.pending && <span className="meta block">Sent. The desk applies it within 15 minutes; totals update after that.</span>}</span></div>
    </div>
    <div className="card chargeedit"><ChargeEditor row={row} data={data} send={send} can={can} onSaved={onSaved} /></div>
    {vendor && <button className="btn mo-more" onClick={vendor}>All charges at {shopName(c.v).name}</button>}
    {line && <button className="btn mo-more" onClick={line.go}>{line.label}</button>}
  </>;
}

/** What a charge row says besides its date: the group it is in and whether it has a note. */
const tagOf = (data: Money | undefined, c: Charge) => {
  const lk = data?.links;
  const g = c.i ? lk?.targets.find((t) => t.key === lk.linked?.[c.i!])?.label : undefined;
  return `${g ? ` · ${g}` : ""}${c.i && lk?.notes?.[c.i] ? " · note" : ""}`;
};

const lineName = (m: MoneyFile, k: string) => k === "needs" ? "Needs" : m.spend.lines.find((l) => l.key === k)?.name ?? k;

/** One spending line (or Needs): this month against usual, the bars, its vendors, and every charge. */
export function CategoryPage({ m, name, recent, openVendor, openCharge, month, data, send }: { m: MoneyFile; name: string; recent: NonNullable<Money["recent"]>; openVendor: (v: string) => void; openCharge: (c: Charge) => void; month?: string; data?: Money; send?: Sender }) {
  const pick = (c: Charge) => (c.i && data && send ? openCharge(c) : openVendor(c.v));
  const l = m.spend.lines.find((x) => x.name === name);
  const key = l?.key ?? (name === "Needs" ? "needs" : "");
  const tr = m.trends.find((x) => x.name === name);
  const d30 = l?.n30 ?? tr?.d30 ?? 0, usual = l?.usual30 ?? tr?.usual30 ?? 0, a3 = l?.n3 ?? tr?.m3 ?? 0, a12 = l ? l.n12 / 12 : tr?.m12 ?? 0;
  const months = useMemo(() => monthsThrough(deskMonth(m)), [m]);
  const allCharges = useMemo(() => key === "needs" ? needCharges(m) : (m.spend.charges ?? []).filter((c) => c.k === key), [m, key]);
  const [mixSel, setMixSel] = useState<string | null>(null);
  const charges = useMemo(() => mixSel ? allCharges.filter((c) => mixKey(c) === mixSel) : allCharges, [allCharges, mixSel]);
  const have = allCharges.length > 0;
  const vals = have ? seriesOf(charges, months) : l?.series ?? [];
  const labels = have ? months : m.monthly?.map((r) => r.month) ?? [];
  const vendors = useMemo(() => vendorsOf(charges, months), [charges, months]);
  const cats = new Set((l?.cats ?? []).map((c) => c.toLowerCase()));
  const [selMonth, setSelMonth] = useState<string | null>(month ?? null);   // a month, not an index: the list of months moves when the data rolls forward
  const oldCharges = !have && cats.size ? recent.filter((r) => cats.has(r.category.toLowerCase())).slice(0, 8) : [];
  return <>
    <div className="card flush">
      <div className="mo-row"><span className="t">Last 30 days</span><span className="mo-num">{fmtFull(d30)}</span></div>
      <div className="mo-row"><span className="t">Usual for 30 days</span><span className="mo-num">{fmtFull(usual)}</span></div>
      <div className="mo-row"><span className="t">3-month average<span className="meta"> per month</span></span><span className="mo-num">{fmtFull(a3)}</span></div>
      <div className="mo-row"><span className="t">12-month average<span className="meta"> per month</span></span><span className="mo-num">{fmtFull(a12)}</span></div>
      <div className="mo-row"><span className="t">12-month total</span><span className="mo-num">{fmtFull(a12 * 12)}</span></div>
    </div>
    {have && <Mix charges={allCharges} months={months} sel={mixSel} setSel={setMixSel}  />}
    {vals.length > 0 && labels.length === vals.length && <><h2>Month by month</h2><MonthBars vals={vals} months={labels} label={name} partial={have} selMonth={selMonth} setSelMonth={setSelMonth} />
      {have && selMonth != null && months.includes(selMonth) && <MonthCharges charges={charges} month={selMonth} open={pick} title={(c) => shopName(c.v).name} meta={(c) => ` · ${shortDate(c.d)}${tagOf(data, c)}`} clear={() => setSelMonth(null)} />}</>}
    {vendors.length > 0 && <><h2>Vendors<span className="meta"> last 12 months</span></h2><VendorList rows={vendors} open={openVendor} /></>}
    {charges.length > 0 && <><h2>All charges<span className="meta"> {chargeCount(charges)}, newest first</span></h2>
      <ChargeHistory charges={charges} filterable open={pick} title={(c) => shopName(c.v).name} meta={(c) => ` · ${shortDate(c.d)}${c.k === key ? "" : ` · ${lineName(m, c.k)}`}${tagOf(data, c)}`} /></>}
    {oldCharges.length > 0 && <><h2>Recent charges</h2>
      <div className="card flush">{oldCharges.map((r) => <ChargeLine key={r.id} c={{ d: r.date, a: -(r.amount ?? 0), v: r.merchant, i: r.id }} />)}</div></>}
    {!l && <p className="note">Needs is everything outside the ten spending lines. The premium-food share of groceries is counted in its own line.</p>}
    {key === "premium_food" && <p className="note">This is an assumed share of groceries, so it has no charges of its own.</p>}
    <p className="note">NCPT and the nanny are left out. A refund comes off the charge it paid back; money back that matches no charge is listed with a plus sign. Tap a charge to recategorize it, put it in a group or leave a note.</p>
  </>;
}

/** One vendor: totals, the bars, which lines it counts in, and every charge. */
export function VendorPage({ m, name, vt, openCat, openCharge, month, data, send }: { m: MoneyFile; name: string; vt?: VendorTotal; openCat: (n: string) => void; openCharge: (c: Charge) => void; month?: string; data?: Money; send?: Sender }) {
  const pick = (c: Charge) => (c.i && data && send ? openCharge(c) : openCat(lineName(m, c.k)));
  const months = useMemo(() => monthsThrough(deskMonth(m)), [m]);
  const allCharges = useMemo(() => vendorCharges(m, name), [m, name]);
  const [mixSel, setMixSel] = useState<string | null>(null);
  const charges = useMemo(() => mixSel ? allCharges.filter((c) => mixKey(c) === mixSel) : allCharges, [allCharges, mixSel]);
  const have = allCharges.length > 0;
  const vals = have ? seriesOf(charges, months) : vt?.series ?? [];
  const labels = have ? months : m.monthly?.map((r) => r.month) ?? [];
  const full = have ? vals.slice(0, 12) : vals;
  const n12 = have || vt?.series ? full.reduce((a, b) => a + b, 0) : vt?.n12 ?? 0;
  const n3 = have || vt?.series ? full.slice(-3).reduce((a, b) => a + b, 0) / 3 : vt?.n3 ?? 0;
  const biggest = charges.reduce((a, c) => Math.max(a, c.a), 0);
  const count12 = charges.filter((c) => months.slice(0, 12).includes(c.d.slice(0, 7))).length;
  const [selMonth, setSelMonth] = useState<string | null>(month ?? null);   // a month, not an index: the list of months moves when the data rolls forward
  const byLine = useMemo(() => {
    const t = new Map<string, number>();
    for (const c of charges) t.set(c.k, (t.get(c.k) ?? 0) + c.a);
    return [...t.entries()].sort((a, b) => b[1] - a[1]);
  }, [charges]);
  return <>
    <div className="card flush">
      <div className="mo-row"><span className="t">12-month total</span><span className="mo-num">{fmtFull(n12)}</span></div>
      <div className="mo-row"><span className="t">12-month average<span className="meta"> per month</span></span><span className="mo-num">{fmtFull(n12 / 12)}</span></div>
      <div className="mo-row"><span className="t">3-month average<span className="meta"> per month</span></span><span className="mo-num">{fmtFull(n3)}</span></div>
      {have && <div className="mo-row"><span className="t">Charges<span className="meta"> last 12 months</span></span><span className="mo-num">{count12}{count12 ? <small> avg {fmtFull(n12 / count12)}</small> : null}</span></div>}
      {have && <div className="mo-row"><span className="t">Biggest charge</span><span className="mo-num">{fmtFull(biggest)}</span></div>}
    </div>
    {have && <Mix charges={allCharges} months={months} sel={mixSel} setSel={setMixSel}  />}
    {vals.length > 0 && labels.length === vals.length && <><h2>Month by month</h2><MonthBars vals={vals} months={labels} label={name} partial={have} selMonth={selMonth} setSelMonth={setSelMonth} />
      {have && selMonth != null && months.includes(selMonth) && <MonthCharges charges={charges} month={selMonth} open={pick} title={(c) => lineName(m, c.k)} meta={(c) => ` · ${shortDate(c.d)}${tagOf(data, c)}`} clear={() => setSelMonth(null)} />}</>}
    {byLine.length > 1 && <><h2>Counted in</h2>
      <div className="card flush">{byLine.map(([k, v]) => <button key={k} className="mo-row tap" onClick={() => openCat(lineName(m, k))}><span className="mo-split"><span className="t">{lineName(m, k)}</span><span className="mo-num">{fmtFull(v)}</span></span></button>)}</div></>}
    {have && <><h2>All charges<span className="meta"> {chargeCount(charges)}, newest first</span></h2>
      <ChargeHistory charges={charges} open={pick} title={(c) => shortDate(c.d)} meta={(c) => `${byLine.length > 1 ? ` · ${lineName(m, c.k)}` : ""}${tagOf(data, c)}`} /></>}
    {!have && <p className="note">The desk's charge list is not in this copy yet; it arrives with the next update.</p>}
    <p className="note">Money out across every spending line. NCPT and the nanny are left out. Tap a charge to recategorize it, put it in a group or leave a note.</p>
  </>;
}
