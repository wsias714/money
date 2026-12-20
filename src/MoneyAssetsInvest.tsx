/* Assets > Investments: how the investments did (market gains against money added), what moved them, every holding three ways, idle cash and tax-deferred room.
   Figures come from the desk's investments block; where the desk could not split an account's change it says so instead of guessing. */
import type { Go } from "./Chrome.tsx";
import { acctName, gainOn, gainPct, holdingRows, idleCash, moveList, perf, perfSeries, shortHistory, typeRows } from "./lib/moneyAssets.ts";
import { allocGroups } from "./lib/moneyEngine.ts";
import { shortDate } from "./lib/moneyFormat.ts";
import { Bar } from "./MoneyOverview.tsx";
import type { AssetsCtx } from "./MoneyAssetsDrill.tsx";
import { LineChart, Row, Seg, fmtFull, fmtK, pc, sf, sk, spc, tone } from "./MoneyAssetsParts.tsx";
import { closesLabel, monthLabel } from "./lib/moneyAssets.ts";

export type Lens = "acct" | "fund" | "type";
const OLD_DAYS = 45;
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const monShort = (d: string) => MON[Number(d.slice(5, 7)) - 1] ?? "";

function Plain({ rows, total }: { rows: { name: string; value: number }[]; total: number }) {
  return <div className="card flush">{rows.map((r) => <div className="mo-step" key={r.name}>
    <div className="mo-split"><span>{r.name}</span><span className="mo-num">{fmtK(r.value)} <small>{total > 0 ? ((r.value / total) * 100).toFixed(1) : "0"}%</small></span></div>
    <Bar value={r.value} max={Math.max(...rows.map((x) => x.value), 1)} label={`${r.name} ${fmtK(r.value)}`} /></div>)}</div>;
}

export function InvestView({ A, lens, setLens, span, setSpan, go }: { A: AssetsCtx; lens: Lens; setLens: (l: Lens) => void; span: "90" | "365"; setSpan: (s: "90" | "365") => void; go: (g: Go) => void }) {
  const { m, accts } = A;
  const inv = m.investments;
  if (!inv || !accts.length) return <div className="empty">Investment figures arrive with the next update from the desk.</div>;
  const p = perf(accts), series = perfSeries(accts), hold = holdingRows(accts), types = typeRows(hold), idle = idleCash(accts);
  const moves = moveList(inv.moves, span), total = inv.total;
  const hist = inv.moves?.since ?? "";
  const short = shortHistory(hist, A.priorMonth);
  const checks = inv.checks ?? [], warns = checks.filter((c) => c.level === "warn"), infos = checks.filter((c) => c.level !== "warn");
  const old = accts.filter((a) => a.days_old > OLD_DAYS);
  const mix = allocGroups(m), mixTotal = m.allocation.classes.reduce((s, c) => s + c.value, 0);
  const idleTotal = idle.reduce((s, x) => s + x.amt, 0);
  const allGain = hold.reduce((s, h) => s + (h.gain ?? 0), 0), allEarn = accts.reduce((s, a) => s + (a.earns ?? 0), 0);
  const gainTotal = lens === "acct" ? p.market : allGain;
  const when = span === "90" ? "90 days" : short ? `since ${monShort(hist)}` : "12 months";
  const open = A.open;
  return <>
    <h2>Performance<small>12 months</small></h2>
    <div className="card flush">
      <div className="as-pad"><small className="meta">Invested</small><span className="as-big">{fmtFull(total)}</span>
        <span className="meta"><span className={tone(inv.change_12m)}>{sf(inv.change_12m)}</span> in 12 months, contributions included</span></div>
      {p.counted > 0 ? <div className="as-two">
        <button onClick={() => open("market")} aria-label={`Market gains ${sf(p.market)}, ${spc(p.ret)} return. Open`}><small>Market gains ›</small><b className={tone(p.market)}>{sf(p.market)}</b><small>{spc(p.ret)} return, dividends included</small></button>
        <button onClick={() => open("contrib")} aria-label={`Money added ${fmtFull(p.added)}. Open`}><small>Money added ›</small><b>{fmtK(p.added)}</b><small>deferrals, employer, transfers in</small></button>
      </div> : <p className="note as-pad">The desk could not split this year's change into money added and market gains yet.</p>}
      {series && <button className="as-sum" onClick={() => open("perf")} aria-label="Value against money put in, 12 months. Open"><span className="as-stack">
        <LineChart series={[{ vals: series.put, cls: "b" }, { vals: series.value }]} first={monthLabel(A.priorMonth)} last={monthLabel(A.nowMonth)} aria="Investment value against start plus money added" />
        <span className="as-legend"><span><i />Value</span><span><i className="b" />Start plus money added</span></span></span></button>}
      {p.skipped > 0 && <button className="as-sum" onClick={() => open("unsplit")}><span>{p.skipped} account{p.skipped === 1 ? "" : "s"} could not be split into added and market</span><span>›</span></button>}
    </div>

    <h2>Big moves<small>money added and the market</small></h2>
    <div className="card flush">
      <div className="as-pad"><div className="mo-seg" role="group" aria-label="Period">
        <button aria-pressed={span === "90"} onClick={() => setSpan("90")}>90 days</button>
        <button aria-pressed={span === "365"} onClick={() => setSpan("365")}>{short ? `Since ${monShort(hist)}` : "12 months"}</button></div></div>
      {moves.length === 0 && <div className="meta as-pad">Nothing moved by much in this period.</div>}
      {moves.map((v, i) => <Row key={i} title={<>{v.label} <span className="chip">{v.k === "market" ? "market" : "added"}</span></>}
        sub={v.k === "market" ? `market, ${when}${v.pct != null ? ` · ${spc(v.pct)}` : ""}` : when}
        value={v.k === "market" ? sf(v.amt) : fmtFull(v.amt)} valueTone={v.k === "market" ? tone(v.amt) : ""}
        onClick={() => open(v.k === "market" ? `fund:${v.sym ?? v.label}` : `flows:${v.inv}`)} />)}
    </div>

    <h2>Holdings<small>tap for detail</small></h2>
    <div className="card flush">
      <div className="as-pad"><Seg value={lens} options={[["acct", "By account"], ["fund", "By holding"], ["type", "By type"]]} onPick={setLens} label="Group holdings" /></div>
      <div className="as-grid three head"><span>{lens === "acct" ? "Account" : lens === "fund" ? "Holding" : "Type"}</span><span>Value</span><span>{short ? "Gain" : "1-yr gain"}</span><span>Yield</span></div>
      {lens === "acct" && accts.map((a, i) => <button key={i} className="as-grid three" onClick={() => open(`acct:${i}`)} aria-label={`${acctName(a)}: ${fmtFull(a.value)}. Open`}>
        <span>{acctName(a)}<small>{total > 0 ? Math.round((a.value / total) * 100) : 0}% of total{a.tracked ? " · priced daily" : a.days_old > OLD_DAYS ? ` · ${a.days_old} days old` : ""}</small></span><span>{fmtK(a.value)}</span>
        <span className={tone(a.market)}>{a.market == null ? "–" : sk(a.market)}<small>{a.market == null ? "not split" : spc(gainPct(a.market, a.value))}</small></span>
        <span>{a.earns == null || a.value <= 0 ? "–" : pc(a.earns / a.value)}</span></button>)}
      {lens === "fund" && hold.map((h) => <button key={h.key} className="as-grid three" onClick={() => open(`fund:${h.key}`)} aria-label={`${h.name}: ${fmtFull(h.value)}. Open`}>
        <span>{h.name}<small>{h.where.length} account{h.where.length === 1 ? "" : "s"} · {total > 0 ? Math.round((h.value / total) * 100) : 0}%</small></span><span>{fmtK(h.value)}</span>
        <span className={tone(h.gain)}>{h.gain == null ? "–" : sk(h.gain)}<small>{spc(gainOn(h.gain, h.gainBase))}</small></span>
        <span>{h.earns == null || h.earnsBase <= 0 ? "–" : pc(h.earns / h.earnsBase)}</span></button>)}
      {lens === "type" && types.map((t) => <button key={t.name} className="as-grid three" onClick={() => open(`type:${t.name}`)} aria-label={`${t.name}: ${fmtFull(t.value)}. Open`}>
        <span>{t.name}<small>{total > 0 ? Math.round((t.value / total) * 100) : 0}% of total</small></span><span>{fmtK(t.value)}</span>
        <span className={tone(t.gain)}>{t.gain == null ? "–" : sk(t.gain)}</span><span>{t.earns == null || t.earnsBase <= 0 ? "–" : pc(t.earns / t.earnsBase)}</span></button>)}
      <button className="as-grid three total" onClick={() => open("market")}><span>All investments</span><span>{fmtK(total)}</span>
        <span className={tone(gainTotal)}>{sk(gainTotal)}{lens === "acct" ? <small>{spc(p.ret)}</small> : null}</span><span>{total > 0 && allEarn > 0 ? pc(allEarn / total) : "–"}</span></button>
    </div>
    {short && lens !== "acct" && <p className="note">Holding-level history starts in {monthLabel(hist.slice(0, 7))}, so these gains cover the time since then until a full year is on file.</p>}

    <h2>Cash sitting idle<small>inside investment accounts</small></h2>
    <div className="card flush"><Row title={<b>{fmtFull(inv.idle_cash ?? idleTotal)}</b>} sub={`in ${idle.length} account${idle.length === 1 ? "" : "s"}`} value="" onClick={idle.length ? () => open("idle") : undefined} label="Cash sitting idle. Open" /></div>

    {m.tax.room.length > 0 && <>
      <h2>Tax-deferred room<small>what is left and by when</small></h2>
      <div className="card flush">{m.tax.room.map((r, i) => <button key={r.id} className="mo-step tap" onClick={() => open(`room:${i}`)} aria-label={`${r.label}: ${fmtFull(r.planned)} of ${fmtFull(r.limit)}. Open`}>
        <div className="mo-split"><span>{r.label}</span><span className="mo-num">{fmtFull(r.planned)} of {fmtFull(r.limit)} ›</span></div>
        <Bar value={r.planned} max={r.limit || 1} label={`${r.label} ${fmtFull(r.planned)} of ${fmtFull(r.limit)}`} />
        {(r.due || r.note) && <div className="meta">{[closesLabel(r.due), r.note].filter(Boolean).join(" · ")}</div>}</button>)}</div>
    </>}

    <div className="mo-tiles t2">
      <button className="mo-tile tap" onClick={() => go({ tab: "spending", flow: "invest" })} aria-label={`Dividends and interest: ${fmtK(inv.dividends_ytd)} year to date. Open the breakdown and the estimate`}><span>Dividends, year to date</span><b>{fmtK(inv.dividends_ytd)}</b><em>estimate and breakdown ›</em></button>
      {inv.fees_year != null && <div className="mo-tile"><span>Fund fees a year</span><b>{fmtK(inv.fees_year)}</b><em>{Math.round(inv.fees_covered_pct ?? 0)}% of holdings priced</em></div>}
      <div className="mo-tile"><span>Tax-advantaged, year to date</span><b>{fmtK(inv.tax_advantaged_ytd)}</b><em>contributions detected</em></div>
      {old.length > 0 && <div className="mo-tile bad"><span>Out of date</span><b>{old.length}</b><em>account{old.length === 1 ? "" : "s"} over {OLD_DAYS} days old</em></div>}
    </div>

    {warns.length > 0 && <>
      <h2>Worth a look<small>{warns.length} to check</small></h2>
      <div className="card flush">{warns.map((c, i) => <div className="mo-ins" key={`${c.kind}-${i}`}>
        <span className="chip warn">{c.kind === "data" ? "Data" : c.kind === "cash" ? "Cash" : c.kind === "concentration" ? "Concentration" : "Check"}</span><span className="tx">{c.text}</span></div>)}</div>
    </>}

    {(inv.groups?.length ?? 0) > 0 && <><h2>How it is taxed</h2><Plain rows={inv.groups!} total={inv.groups!.reduce((s, g) => s + g.value, 0)} /></>}
    {mix.length > 0 && <><h2>Against your targets<small>tap to set them</small></h2><button className="mo-tap-card" onClick={() => go({ tab: "plan", sub: "mix" })} aria-label="Open Mix, where you set targets"><Plain rows={mix} total={mixTotal} /></button></>}
    {(inv.managers?.length ?? 0) > 0 && <><h2>By fund company</h2><Plain rows={inv.managers!.map((x) => ({ name: x.name, value: x.value }))} total={(inv.groups ?? []).reduce((s, g) => s + g.value, 0) || inv.total} /></>}
    {infos.length > 0 && <details className="more"><summary>Notes from the desk ({infos.length})</summary>
      <div className="card flush">{infos.map((c, i) => <div className="mo-ins" key={`${c.kind}-${i}`}><span className="tx">{c.text}</span></div>)}</div></details>}
    <p className="note">Same figures as the desk's Investments tab{inv.as_of ? `, holdings as of ${shortDate(inv.as_of)}` : ""}. Statement-based accounts (the NCPT 401(k) and the RSUs) are only as current as their last statement.</p>
  </>;
}
