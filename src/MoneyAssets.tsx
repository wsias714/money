/* Assets (12-20, replaces Invest): the whole balance sheet in one go with what each asset earns against what each loan costs, the investments with performance and every
   holding three ways, and the 10-year projection. All figures come from the desk's file (balance_sheet.lines, investments, balance_sheet.path); the pure maths is in
   lib/moneyAssets.ts. Every row and figure opens a page (MoneyAssetsDrill.tsx) and a page's rows open the next. */
import "./MoneyAssets.css";
import { useEffect, useState } from "react";
import type { Go } from "./Chrome.tsx";
import type { Sender } from "./Answer.tsx";
import type { MoneyFile, PlanState } from "./lib/moneyTypes.ts";
import { bridge, debtLines, earnsVsCosts, rateLadder, sheetGroups, shares, spareTen, totals, totalYield, yieldOf, OWED, owedLines } from "./lib/moneyAssets.ts";
import type { Basis } from "./lib/moneyAssets.ts";
import { planDelta } from "./lib/moneyNetWorth.ts";
import { DrillSheet } from "./MoneyAssetsDrill.tsx";
import type { AssetsCtx, ScenKey } from "./MoneyAssetsDrill.tsx";
import { InvestView } from "./MoneyAssetsInvest.tsx";
import type { Lens } from "./MoneyAssetsInvest.tsx";
import { Books } from "./MoneyAssetsBooks.tsx";
import { ProjectView } from "./MoneyAssetsProject.tsx";
import { axisMoney } from "./lib/moneyFormat.ts";
import { Bar } from "./MoneyOverview.tsx";
import { Fold, Why } from "./Fold.tsx";
import { catClass } from "./lib/catColor.ts";
import { Chg, Row, Seg, ShareBar, Spark, fmtFull, fmtK, pc, sf, sk, spc, tone } from "./MoneyAssetsParts.tsx";

type View = "bs" | "inv" | "proj";
const VIEWS: [View, string][] = [["bs", "Balance sheet"], ["inv", "Investments"], ["proj", "Projection"]];

export function MoneyAssets({ m, plan, setPlan, go, send, can, initial }: { m: MoneyFile; plan: PlanState | null; setPlan: (p: PlanState) => void; go: (g: Go) => void; send: Sender; can: boolean; initial?: View | "mix" }) {
  const [view, setView] = useState<View>(initial === "mix" ? "inv" : initial ?? "bs");
  useEffect(() => { if (initial === "mix") document.getElementById("mix")?.scrollIntoView(); }, [initial]);   // a link to the mix lands on it
  const [basis, setBasis] = useState<Basis>("value");
  const [afterTax, setAfterTax] = useState(false);
  const [lens, setLens] = useState<Lens>("acct");
  const [span, setSpan] = useState<"90" | "365">("90");
  const [scen, setScen] = useState<ScenKey>("base");
  const [withPlans, setWithPlans] = useState(true);
  const [stack, setStack] = useState<string[]>([]);

  const bs = m.balance_sheet, lines = bs.lines ?? [], path = bs.path;
  const accts = m.investments?.accounts ?? [];
  if (!lines.length) return <div className="empty">The balance sheet arrives with the next update from the desk.</div>;
  const marginal = m.tax?.marginal_rate ?? 0;
  const delta = path && plan ? planDelta(m, plan, path.months) : [];
  const use = withPlans && delta.some((d) => d !== 0);
  const open = (k: string) => setStack((s) => [...s, k]);
  const A: AssetsCtx = {
    m, lines, accts, path, priorMonth: bs.prior_month, nowMonth: bs.now_month, basis, afterTax, marginal, scen,
    adjNw: (vals) => vals.map((v, i) => v - (use ? delta[i] ?? 0 : 0)),
    open, leave: (g) => { setStack([]); go(g); }, send, can,
  };
  const pick = (v: View) => { setView(v); window.scrollTo(0, 0); };

  const tot = totals(lines, m.net_worth?.change_12m), groups = sheetGroups(lines), debts = debtLines(lines), owed = owedLines(lines);
  const br = bridge(lines, accts, m.net_worth?.change_12m), ev = earnsVsCosts(lines), ty = totalYield(lines, basis);
  const ladder = rateLadder(lines, marginal, afterTax), spare = spareTen(lines, marginal, afterTax), sh = shares(groups);
  const hist = path && path.hist.length >= 13 ? path.hist.slice(-13) : [];
  const maxBridge = Math.max(...br.items.map((b) => Math.abs(b.amt)), 1);
  const shown = ladder.slice(0, 8);
  const cardsDebt = debts.filter((x) => x.l.group === "Credit cards");
  const debtGroups = [...new Set(debts.map((x) => x.l.group))].map((name) => ({ name, value: debts.filter((x) => x.l.group === name).reduce((t, x) => t + x.l.value, 0) })).sort((a, b) => b.value - a.value);

  return <div className="as">
    <div className="as-hero">
      <button className="as-hero-main" onClick={() => open("nw")} aria-label={`Net worth ${fmtFull(tot.nw)}. Open`}>
        <small>Net worth</small><span className="as-big">{fmtFull(tot.nw)}</span>
        {tot.change != null ? <span className="as-chg">{sf(tot.change)} in 12 months{tot.pct != null ? ` (${spc(tot.pct)})` : ""}</span> : <span className="as-chg">no reading from a year ago</span>}
        {tot.owedToYou > 0 && <span className="as-chg">plus {fmtFull(tot.owedToYou)} pay owed to you</span>}
        {hist.length > 1 && <span className="as-spark"><span className="as-scale"><small>{axisMoney(Math.max(...hist), 10000)}</small><small>{axisMoney(Math.min(...hist), 10000)}</small></span><Spark vals={hist} aria={`Net worth, 12 months, between ${fmtFull(Math.min(...hist))} and ${fmtFull(Math.max(...hist))}`} /></span>}
      </button>
      <div className="as-two">
        <button onClick={() => open("owns")} aria-label={`Owns ${fmtFull(tot.owns)}. Open`}><small>Owns ›</small><b>{fmtK(tot.owns)}</b><small className={tone(tot.ownsChange)}>{tot.ownsChange == null ? "" : `${sk(tot.ownsChange)} in 12 months`}</small></button>
        <button onClick={() => open("owed")} aria-label={`Owes ${fmtFull(tot.owed)}. Open`}><small>Owes ›</small><b>{fmtK(tot.owed)}</b><small className={tone(tot.owedChange, true)}>{tot.owedChange == null ? "" : `${sk(tot.owedChange)} in 12 months`}</small></button>
      </div>
    </div>

    <div className="as-tabs" role="tablist" aria-label="Assets views">
      {VIEWS.map(([k, l]) => <button key={k} role="tab" aria-selected={view === k} onClick={() => pick(k)}>{l}</button>)}
    </div>

    {view === "bs" && <>
      <h2>What you own<small>{fmtK(tot.owns)}</small></h2>
      <div className="card flush">{groups.map((g) => <button key={g.name} className="mo-step tap" onClick={() => open(`group:${g.name}`)} aria-label={`${g.name}: ${fmtFull(g.value)}. Open`}>
        <div className="mo-split"><span>{g.name}</span><span className="mo-num">{fmtK(g.value)} ›</span></div>
        <Bar value={Math.max(0, g.value)} max={Math.max(1, tot.owns)} label={`${g.name}: ${fmtK(g.value)} of ${fmtK(tot.owns)}`} />
      </button>)}
        {owed.length > 0 && <button className="mo-step tap" onClick={() => open(`group:${OWED}`)} aria-label={`Pay owed to you: ${fmtFull(tot.owedToYou)}. Open`}>
          <div className="mo-split"><span>Pay owed to you <small>not in net worth</small></span><span className="mo-num">{fmtK(tot.owedToYou)} ›</span></div></button>}
      </div>

      <h2>What you owe<small>{fmtK(tot.owed)}</small></h2>
      <div className="card flush">{debtGroups.map((g) => <button key={g.name} className="mo-step tap" onClick={() => open(`group:${g.name}`)} aria-label={`${g.name}: ${fmtFull(g.value)}. Open`}>
        <div className="mo-split"><span>{g.name}</span><span className="mo-num">{fmtK(g.value)} ›</span></div>
        <Bar value={Math.max(0, g.value)} max={Math.max(1, tot.owed)} tone="muted" label={`${g.name}: ${fmtK(g.value)} of ${fmtK(tot.owed)}`} />
      </button>)}
        <button className="as-sum" onClick={() => open("nw")}><b>Net worth</b><b>{fmtFull(tot.nw)} ›</b></button>
      </div>

      <Fold title="Line by line" sub="yearly change, yields and loan rates">
      <h3>Owned: value · 1-year change · yield</h3>
      <div className="card flush">
        <div className="as-pad"><Seg value={basis} options={[["value", "Yield on value"], ["equity", "Yield on equity"]]} onPick={setBasis} label="Yield basis" /></div>
        <div className="as-grid three head"><span>Asset</span><span>Value</span><span>1-yr change</span><span>Yield</span></div>
        {groups.map((g) => <div key={g.name}>
          <button className="as-grid three grp" onClick={() => open(`group:${g.name}`)} aria-label={`${g.name}: ${fmtFull(g.value)}. Open`}>
            <span>{g.name}</span><span>{fmtK(g.value)}</span><Chg d={g.change} pct={g.pct} /><span>{g.earns == null || g.value <= 0 ? "–" : pc(g.earns / g.value)}</span></button>
          {g.lines.map(({ l, i }) => { const y = yieldOf(l, lines, basis); return <button key={i} className="as-grid three" onClick={() => open(`line:${i}`)} aria-label={`${l.line}: ${fmtFull(l.value)}. Open`}>
            <span>{l.line}{l.stale ? <small>old value</small> : l.loan && basis === "equity" ? <small>on equity, after its loan</small> : null}</span><span>{fmtK(l.value)}</span>
            <Chg d={l.prior == null ? null : l.value - l.prior} pct={l.prior != null && l.prior > 0 ? (l.value - l.prior) / l.prior : null} est={l.prior_est} /><span>{y.pct == null ? "–" : pc(y.pct)}</span></button>; })}
        </div>)}
        <button className="as-grid three total" onClick={() => open("owns")}><span>Total owned</span><span>{fmtK(tot.owns)}</span><Chg d={tot.ownsChange} pct={null} /><span>{ty.pct == null ? "–" : pc(ty.pct)}</span></button>
        {owed.length > 0 && <button className="as-grid three" onClick={() => open(`group:${OWED}`)} aria-label={`Pay owed to you: ${fmtFull(tot.owedToYou)}. Open`}><span>Pay owed to you<small>not yet paid, after estimated tax</small></span><span>{fmtK(tot.owedToYou)}</span><span className="meta">not tracked a year ago</span><span>–</span></button>}
      </div>

      <h3>Owed: balance · 1-year change · rate</h3>
      <div className="card flush">
        <div className="as-grid three head"><span>Loan</span><span>Balance</span><span>1-yr change</span><span>Rate</span></div>
        {debts.map(({ l, i }) => <button key={i} className="as-grid three" onClick={() => open(`line:${i}`)} aria-label={`${l.line}: ${fmtFull(l.value)}. Open`}>
          <span>{l.line}{l.earns != null && l.earns > 0 ? <small>{fmtFull(l.earns)} interest a year</small> : l.group === "Credit cards" ? <small>paid in full</small> : null}</span><span>{fmtK(l.value)}</span>
          <Chg d={l.prior == null ? null : l.value - l.prior} pct={l.prior != null && l.prior > 0 ? (l.value - l.prior) / l.prior : null} debt /><span>{l.rate == null ? "–" : pc(l.rate, 2)}</span></button>)}
        <button className="as-grid three total" onClick={() => open("owed")}><span>Total owed</span><span>{fmtK(tot.owed)}</span><Chg d={tot.owedChange} pct={null} debt /><span>{ev.interest > 0 && tot.owed > 0 ? pc(ev.interest / tot.owed, 2) : "–"}</span></button>
      </div>
      {cardsDebt.length > 0 && <Why>Credit cards are paid in full each month, so they carry no interest.</Why>}
      {lines.some((l) => l.method) && <div className="card flush"><Row title="Check every line" sub="where each figure comes from and what it assumes" value="" onClick={() => open("sources")} /></div>}
      </Fold>

      <Fold title="What moved net worth" sub={`${sf(br.change)} in 12 months`}>
      <div className="card flush">
        {br.items.map((b) => <button key={b.key} className="mo-step tap" onClick={() => open(b.go)} aria-label={`${b.label}: ${sf(b.amt)}. Open`}>
          <div className="mo-split"><span>{b.label}</span><span className={`mo-num ${tone(b.amt)}`}>{sf(b.amt)} ›</span></div>
          <Bar value={Math.abs(b.amt)} max={maxBridge} tone={b.amt >= 0 ? "ok" : "bad"} label={`${b.label} ${sf(b.amt)}`} /></button>)}
        <button className="as-sum" onClick={() => open("nw")}><b>Total change</b><b className={tone(br.change)}>{sf(br.change)} ›</b></button>
      </div>
      </Fold>

      <Fold title="Earns against costs" sub="last 12 months">
      <div className="card flush">
        <Row title="Assets paid" sub="rent, dividends, interest" value={fmtFull(ev.paid)} onClick={() => open("paid")} />
        <Row title="Of which can reach your bank" sub="not inside a 401(k), IRA or HSA" value={fmtFull(ev.usable)} onClick={() => open("paid")} />
        <Row title="Loans charge" sub="interest, next 12 months" value={`−${fmtFull(ev.interest)}`} onClick={() => open("interest")} />
        <Row title={<b>Paid less charged</b>} value={<b>{sf(ev.gap)}</b>} valueTone={tone(ev.gap)} onClick={() => open("gap")} />
      </div>
      {ev.unknown > 0 && <Why>{ev.unknown} account{ev.unknown === 1 ? " has" : "s have"} no figure for what {ev.unknown === 1 ? "it" : "they"} paid, so the total is a floor.</Why>}
      </Fold>

      <Fold title="Rates side by side" sub="what money earns and costs">
      <div className="card flush">
        <div className="as-pad"><Seg value={afterTax ? "after" : "before"} options={[["before", "Before tax"], ["after", "After tax"]]} onPick={(v) => setAfterTax(v === "after")} label="Tax basis" /></div>
        {shown.map((r) => <Row key={r.key} title={r.name} sub={r.cost ? "costs" : "earns"} value={pc(r.rate, 2)} valueTone={r.cost ? "as-cost" : "as-earn"} onClick={() => open(r.go)} />)}
        {ladder.length > shown.length && <Row title={`${ladder.length - shown.length} more`} value="" onClick={() => open("rates")} />}
        <Row title={`A spare $10,000, a year ${afterTax ? "after" : "before"} tax`} sub="the best use at today's rates" value={spare[0] ? fmtFull(spare[0].value) : "–"} onClick={() => open("spare")} />
      </div>
      {afterTax && <Why>After tax uses your marginal rate and treats mortgage interest as deductible, which the $750,000 loan limit can cut back. An estimate.</Why>}
      </Fold>

      <Fold title="Value against cash" sub="where the money sits and what it pays">
      <div className="card flush">
        <button className="as-sum" onClick={() => open("owns")} aria-label="Share of value by group. Open"><span className="as-stack"><span className="meta">Share of value</span><ShareBar shares={sh.map((x) => x.value)} names={sh.map((x) => x.name)} aria="Share of value by group" /></span><span>›</span></button>
        <button className="as-sum" onClick={() => open("paid")} aria-label="Share of cash paid by group. Open"><span className="as-stack"><span className="meta">Share of cash paid</span><ShareBar shares={sh.map((x) => x.cash)} names={sh.map((x) => x.name)} aria="Share of cash paid by group" /></span><span>›</span></button>
        <div className="as-key">{sh.map((x) => <span key={x.name}><i className={catClass(x.name)} />{x.name} {Math.round(x.value * 100)}% of value, {Math.round(x.cash * 100)}% of cash</span>)}</div>
      </div>
      </Fold>

      <Books m={m} go={go} />
      <Why>Same balances as the desk's balance sheet. A year-ago figure is the balance on the same date last year; a mark means the desk had to estimate it. Property values are as last updated. Tap any value to see what is behind it.</Why>
    </>}

    {view === "inv" && <InvestView A={A} lens={lens} setLens={setLens} span={span} setSpan={setSpan} go={go} plan={plan} setPlan={setPlan} />}
    {view === "proj" && <ProjectView A={A} scen={scen} setScen={setScen} withPlans={withPlans} setWithPlans={setWithPlans} delta={delta} />}

    <DrillSheet stack={stack} ctx={A} back={() => setStack((s) => s.slice(0, -1))} close={() => setStack([])} />
  </div>;
}
