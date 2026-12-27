/* Every page behind a tap on the Assets screen. One sheet; a tap on a row inside it pushes the next page and Back pops it (the mockup's stack). Pages are plain
   functions of a key like "line:3" or "acct:1" and the screen's context, so any figure can open any other page. */
import type { ReactNode } from "react";
import { Sheet } from "./Chrome.tsx";
import type { Go } from "./Chrome.tsx";
import type { Sender } from "./Answer.tsx";
import type { BalanceLine, InvAccount, MoneyFile, NetWorthPath } from "./lib/moneyTypes.ts";
import { acctName, bridge, debtLines, earnsVsCosts, gainOn, gainPct, holdingRows, idleCash, monthLabel, ownedLines, owedLines, perf, perfSeries, projCols, projDebt, projGroups, resetMonth,
  rateLadder, sheetGroups, shortHistory, spareTen, totals, typeRows, yieldOf, OWED, closesLabel, METHODS } from "./lib/moneyAssets.ts";
import { shortDate } from "./lib/moneyFormat.ts";
import { yearEnds } from "./lib/moneyNetWorth.ts";
import type { Basis, IndexedLine } from "./lib/moneyAssets.ts";
import { LineChart, MonthBars, Row, fmtFull, fmtK, monthsAfter, pc, sf, sk, spc, tone } from "./MoneyAssetsParts.tsx";
import { HomeValue } from "./MoneyNetWorth.tsx";
import { AccountFlows, FlowTables } from "./MoneyAssetsFlows.tsx";

export type ScenKey = "cautious" | "base" | "strong";
export interface AssetsCtx {
  m: MoneyFile; lines: BalanceLine[]; accts: InvAccount[]; path?: NetWorthPath; priorMonth?: string; nowMonth?: string;
  basis: Basis; afterTax: boolean; marginal: number; scen: ScenKey; adjNw: (vals: number[]) => number[];
  open: (k: string) => void; leave: (g: Go) => void; send?: Sender; can: boolean;
}

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const monShort = (d: string) => MON[Number(d.slice(5, 7)) - 1] ?? "";
const sumSeries = (ls: BalanceLine[]): (number | null)[] | null => {
  const ss = ls.map((l) => l.series).filter((s): s is (number | null)[] => !!s && s.length === 13);
  if (!ss.length || ss.length !== ls.length) return null;
  return Array.from({ length: 13 }, (_, i) => (ss.every((s) => s[i] != null) ? ss.reduce((a, s) => a + (s[i] as number), 0) : null));
};
const Card = ({ title, small, children, flush = true }: { title?: string; small?: string; children: ReactNode; flush?: boolean }) => <>
  {title ? <h2>{title}{small ? <small>{small}</small> : null}</h2> : null}<div className={`card${flush ? " flush" : ""}`}>{children}</div></>;
const Note = ({ children }: { children: ReactNode }) => <p className="note">{children}</p>;

/** "Value, 12 months": a chart over the year the lines cover. */
function YearChart({ vals, ctx, aria }: { vals: (number | null)[] | null | undefined; ctx: AssetsCtx; aria: string }) {
  if (!vals || vals.every((v) => v == null)) return <div className="meta as-pad">No month-by-month history for this one.</div>;
  return <div className="as-pad"><LineChart series={[{ vals }]} first={monthLabel(ctx.priorMonth)} last={monthLabel(ctx.nowMonth)} aria={aria} /></div>;
}

/** What a year ago, change and now look like on a page. */
function ThenNow({ value, prior, debt = false, est = false, pct }: { value: number; prior: number | null | undefined; debt?: boolean; est?: boolean; pct?: number | null }) {
  const d = prior == null ? null : value - prior;
  return <>
    {prior != null ? <Row title="A year ago" sub={est ? "estimated: no reading that far back" : undefined} value={fmtFull(prior)} /> : <Row title="A year ago" value="no reading" />}
    {d != null && <Row title="Change in 12 months" value={sf(d)} valueTone={tone(d, debt)} valueSub={pct !== undefined ? spc(pct) : prior != null && prior > 0 ? spc(d / prior) : undefined} />}
  </>;
}

function lineRows(xs: IndexedLine[], ctx: AssetsCtx, debt = false) {
  return xs.map(({ l, i }) => <Row key={i} title={l.line} sub={l.earns != null && !debt ? `paid ${fmtFull(l.earns)} a year` : debt && l.rate != null ? `${pc(l.rate)} · interest ${fmtFull(l.earns ?? 0)} a year` : undefined}
    value={fmtFull(l.value)} valueSub={l.prior != null ? sk(l.value - l.prior) : undefined} valueTone={tone(l.prior == null ? null : l.value - l.prior, debt)} onClick={() => ctx.open(`line:${i}`)} />);
}

function holdingTable(a: InvAccount, ctx: AssetsCtx) {
  const hs = a.holdings ?? [];
  if (!hs.length) return <div className="meta as-pad">No holdings on file for this account.</div>;
  return <>
    <div className="as-grid three head"><span>Holding</span><span>Value</span><span>Gain</span><span>Fee a year</span></div>
    {hs.map((h, i) => <button key={i} className="as-grid three" onClick={() => ctx.open(`fund:${h.sym || h.fund}`)} aria-label={`${h.fund}: ${fmtFull(h.value)}. Open`}>
      <span>{h.fund}<small>{h.cls} · {a.value > 0 ? Math.round((h.value / a.value) * 100) : 0}%</small></span>
      <span>{fmtK(h.value)}</span>
      <span className={tone(h.gain)}>{h.gain == null ? "–" : sk(h.gain)}{h.gain != null && h.since && shortHistory(h.since, ctx.priorMonth) ? <small>since {monShort(h.since)}</small> : null}</span>
      <span>{h.er == null ? "–" : fmtFull((h.value * h.er) / 100)}</span></button>)}
  </>;
}

export function pageFor(key: string, ctx: AssetsCtx): { title: string; body: ReactNode } | null {
  const [type, ...rest] = key.split(":");
  const arg = rest.join(":");
  const { lines, accts, m, path } = ctx;
  const tot = totals(lines, m.net_worth?.change_12m), groups = sheetGroups(lines), br = bridge(lines, accts, m.net_worth?.change_12m);
  const go = (g: Go) => ctx.leave(g);

  if (type === "nw") {
    const hist = path && path.hist.length >= 13 ? path.hist.slice(-13) : null;
    const prior = tot.change == null ? null : tot.nw - tot.change;
    return { title: "Net worth", body: <>
      <Card title="12 months"><YearChart vals={hist} ctx={ctx} aria="Net worth, 12 months" /></Card>
      <Card title="Then and now">
        <ThenNow value={tot.nw} prior={prior} pct={tot.pct} />
        <Row title="Owns" value={fmtFull(tot.owns)} onClick={() => ctx.open("owns")} />
        <Row title="Owes" value={fmtFull(tot.owed)} onClick={() => ctx.open("owed")} />
        <Row title={<b>Net worth</b>} sub="accounts only" value={<b>{fmtFull(tot.nw)}</b>} />
        {tot.owedToYou > 0 && <Row title="Pay owed to you" sub="earned or granted, not yet paid, after estimated tax" value={fmtFull(tot.owedToYou)} onClick={() => ctx.open("group:" + OWED)} />}
      </Card>
      <Card title="What moved it" small="12 months">{br.items.map((b) => <Row key={b.key} title={b.label} value={sf(b.amt)} valueTone={tone(b.amt)} onClick={() => ctx.open(b.go)} />)}</Card>
      {tot.missing > 0 && <Note>{tot.missing} account{tot.missing === 1 ? " has" : "s have"} no reading from a year ago, so {m.net_worth?.change_12m == null ? `the change leaves ${tot.missing === 1 ? "it" : "them"} out` : `all of ${tot.missing === 1 ? "it" : "them"} counts as change`}.</Note>}
    </> };
  }

  if (type === "owns" || type === "owed") {
    const debt = type === "owed", xs = debt ? debtLines(lines) : ownedLines(lines);
    return { title: debt ? "What you owe" : "What you own", body: <>
      <Card title="12 months"><YearChart vals={sumSeries(xs.map((x) => x.l))} ctx={ctx} aria={debt ? "Debts, 12 months" : "Assets, 12 months"} /></Card>
      <Card title={debt ? "By loan" : "By asset"}>{lineRows(xs, ctx, debt)}<Row title={<b>Total</b>} value={<b>{fmtFull(debt ? tot.owed : tot.owns)}</b>} valueSub={sk(debt ? tot.owedChange : tot.ownsChange)} /></Card>
    </> };
  }

  if (type === "group") {
    const g = groups.find((x) => x.name === arg);
    const owed = arg === OWED;
    const loans = debtLines(lines).filter((x) => x.l.group === arg);
    if (loans.length) return { title: arg, body: <>
      <Card title="12 months"><YearChart vals={sumSeries(loans.map((x) => x.l))} ctx={ctx} aria={`${arg}, 12 months`} /></Card>
      <Card title="In this group">{lineRows(loans, ctx, true)}<Row title={<b>Total</b>} value={<b>{fmtFull(loans.reduce((a, x) => a + x.l.value, 0))}</b>} /></Card>
    </> };
    const xs = owed ? owedLines(lines) : g?.lines ?? [];
    if (!xs.length) return null;
    const value = xs.reduce((a, x) => a + x.l.value, 0);
    return { title: arg, body: <>
      {!owed && <Card title="12 months"><YearChart vals={sumSeries(xs.map((x) => x.l))} ctx={ctx} aria={`${arg}, 12 months`} /></Card>}
      {!owed && g && <Card title="Then and now"><ThenNow value={g.value} prior={g.change == null ? null : g.value - g.change} pct={g.pct} /><Row title={<b>Now</b>} value={<b>{fmtFull(g.value)}</b>} /></Card>}
      <Card title="In this group">{lineRows(xs, ctx)}<Row title={<b>Total</b>} value={<b>{fmtFull(value)}</b>} /></Card>
      {owed && <Note>Counted like a receivable: earned or granted but not yet paid, after estimated tax. Each item turns into cash when it lands. It was not tracked a year ago, so it is left out of the year's change.</Note>}
    </> };
  }

  if (type === "line") {
    const i = Number(arg), l = lines[i];
    if (!l) return null;
    const debt = l.side === "debt";
    const yv = yieldOf(l, lines, "value"), ye = yieldOf(l, lines, "equity");
    const d = l.loan ? lines.findIndex((x) => x.line === l.loan && x.side === "debt") : -1;
    const asset = l.inv != null ? accts[l.inv] : undefined;
    const secured = debt ? lines.findIndex((x) => x.loan === l.line) : -1;
    return { title: l.line, body: <>
      {asset?.history ? <AccountFlows key={key} h={asset.history} name={l.line} onAll={() => ctx.open(`flows:${l.inv}`)} />
        : <Card title={debt ? "Balance, 12 months" : "Value, 12 months"}><YearChart vals={l.series} ctx={ctx} aria={`${l.line}, 12 months`} /></Card>}
      <Card title="Figures">
        <Row title={debt ? "Owed" : "Value"} sub={l.basis} value={fmtFull(l.value)} />
        <ThenNow value={l.value} prior={l.prior} debt={debt} est={l.prior_est} />
        {asset?.added != null && <Row title="Of that, money added" sub="deposits less withdrawals" value={sf(asset.added)} onClick={() => ctx.open(`flows:${l.inv}`)} />}
        {asset?.market != null && <Row title="Of that, market change" sub="dividends included" value={sf(asset.market)} valueTone={tone(asset.market)} />}
        {!debt && <Row title={asset ? "Dividends and interest, 12 months" : "Cash paid, 12 months"} sub={l.rent ? "rent less costs, before the loan's interest" : l.loan ? "no rent counted" : undefined} value={l.earns == null ? "not known" : fmtFull(l.earns)} />}
        {!debt && l.earns != null && <Row title="Yield on value" value={pc(yv.pct)} />}
        {!debt && d >= 0 && <>
          <Row title="Its loan" sub={pc(lines[d].rate)} value={fmtFull(lines[d].value)} onClick={() => ctx.open(`line:${d}`)} />
          <Row title="Equity" sub="value less the loan" value={fmtFull(l.value - lines[d].value)} />
          <Row title="Cash after the loan's interest" value={ye.cash == null ? "–" : sf(ye.cash)} valueTone={tone(ye.cash)} />
          <Row title="Yield on equity" value={pc(ye.pct)} valueTone={tone(ye.pct)} />
        </>}
        {debt && l.rate != null && <Row title="Rate" value={pc(l.rate, 3)} />}
        {debt && l.rate != null && <Row title="Rate after tax" sub="estimate: treats the interest as deductible" value={pc(l.rate * (1 - ctx.marginal), 2)} />}
        {debt && l.earns != null && <Row title="Interest, next 12 months" sub="at today's balance, on the loan's schedule" value={fmtFull(l.earns)} />}
        {debt && secured >= 0 && <Row title="Secured on" value={lines[secured].line} onClick={() => ctx.open(`line:${secured}`)} />}
        {debt && l.group === "Credit cards" && <Row title="Interest" sub="paid in full each month" value="none" />}
      </Card>
      {l.source && <Card title="Where this comes from">
        <div className="as-pad">{l.source}</div>
        {l.facts?.map((f, k) => <div className="as-fact" key={k}><span>{f.k}</span><span>{f.v}</span></div>)}
        {l.fix && <div className="meta as-pad">To correct it: {l.fix}</div>}
      </Card>}
      {debt && l.rate != null && l.rate > 0 && <Card title="Pay $10,000 extra"><Row title="Interest saved in a year" value={fmtFull(10000 * l.rate)} /><Row title="After tax" sub="estimate" value={fmtFull(10000 * l.rate * (1 - ctx.marginal))} /></Card>}
      {asset && <Card title="Account"><Row title={acctName(asset)} sub={`balance ${asset.days_old} days old${asset.stale ? ", stale" : ""}`} value={fmtFull(asset.value)} onClick={() => ctx.open(`acct:${l.inv}`)} /></Card>}
      {l.detail?.length ? <Card title="Terms" flush={false}><ul className="nw-detail">{l.detail.map((t, k) => <li key={k}>{t}</li>)}</ul></Card> : null}
      {l.home && <Card title="Update the value" flush={false}><HomeValue l={l} send={ctx.send} can={ctx.can} /></Card>}
      {l.stale && <Note>This value is old. Old values are carried forward until someone updates them.</Note>}
    </> };
  }

  if (type === "sources") {
    const all = lines.map((l, i) => ({ l, i }));
    return { title: "Check every line", body: <>
      {METHODS.map(([method, title, what]) => {
        const xs = all.filter((x) => x.l.method === method);
        return xs.length ? <div key={method}>
          <Card title={title} small={`${xs.length}`}>{xs.map(({ l, i }) => <Row key={i} title={l.line} sub={l.basis} value={fmtFull(l.value)} valueSub={l.side === "debt" ? "owed" : undefined} onClick={() => ctx.open(`line:${i}`)} />)}</Card>
          <Note>{what}</Note>
        </div> : null;
      })}
      {all.some((x) => !x.l.method) && <Card title="No explanation yet">{all.filter((x) => !x.l.method).map(({ l, i }) => <Row key={i} title={l.line} sub={l.basis} value={fmtFull(l.value)} onClick={() => ctx.open(`line:${i}`)} />)}</Card>}
      {(m.balance_sheet.notes?.length ?? 0) > 0 && <Card title="Forecast assumptions" flush={false}><ul className="nw-detail">{m.balance_sheet.notes!.map((t, k) => <li key={k}>{t}</li>)}</ul></Card>}
    </> };
  }

  if (type === "contrib") {
    const ok = accts.map((a, i) => ({ a, i })).filter((x) => x.a.added != null);
    const total = ok.reduce((s, x) => s + (x.a.added as number), 0);
    return { title: "Money added", body: <>
      <Card title="By account, 12 months">{ok.sort((p, q) => Math.abs(q.a.added as number) - Math.abs(p.a.added as number)).map(({ a, i }) => <Row key={i} title={acctName(a)} value={fmtFull(a.added as number)} onClick={() => ctx.open(`flows:${i}`)} />)}
        <Row title={<b>Total</b>} value={<b>{fmtFull(total)}</b>} /></Card>
      <Note>Deposits, deferrals, employer contributions and transfers in, net of withdrawals, from each account's transactions. Dividends and fund distributions are not counted here: they are part of the market change.</Note>
      {accts.some((a) => a.added == null) && <Row title="Accounts that could not be split" value={`${accts.filter((a) => a.added == null).length}`} onClick={() => ctx.open("unsplit")} />}
    </> };
  }

  if (type === "unsplit") {
    const xs = accts.map((a, i) => ({ a, i })).filter((x) => x.a.added == null);
    return { title: "Accounts not split", body: <>
      <Card>{xs.map(({ a, i }) => <Row key={i} title={acctName(a)} sub={a.why} value={fmtFull(a.value)} valueSub={a.prior != null ? sk(a.value - a.prior) : undefined} onClick={() => ctx.open(`acct:${i}`)} />)}</Card>
      <Note>For these the desk cannot tell money put in from market change, because the bank feed or the account's transactions do not show every deposit. Their change is shown as one figure.</Note>
    </> };
  }

  if (type === "market") {
    const p = perf(accts), rows = holdingRows(accts).filter((h) => h.gain != null).sort((a, b) => (b.gain as number) - (a.gain as number));
    const ok = accts.map((a, i) => ({ a, i })).filter((x) => x.a.market != null);
    return { title: "Market gains", body: <>
      <Card title="By account, 12 months">{ok.sort((x, y) => (y.a.market as number) - (x.a.market as number)).map(({ a, i }) => <Row key={i} title={acctName(a)} sub={`${spc(gainPct(a.market as number, a.value))} return, dividends included`} value={sf(a.market as number)} valueTone={tone(a.market)} onClick={() => ctx.open(`acct:${i}`)} />)}
        <Row title={<b>Total</b>} sub={`${spc(p.ret)} return`} value={<b>{sf(p.market)}</b>} /></Card>
      {rows.length > 0 && <Card title="By holding" small={shortHistory(rows[0].since, ctx.priorMonth) ? `price moves since ${monShort(rows[0].since)}` : "price moves"}>
        {rows.map((h) => <Row key={h.key} title={h.name} value={sf(h.gain)} valueTone={tone(h.gain)} onClick={() => ctx.open(`fund:${h.key}`)} />)}</Card>}
      {p.skipped > 0 && <Note>{p.skipped} account{p.skipped === 1 ? " is" : "s are"} left out of the total: the desk cannot split {p.skipped === 1 ? "its" : "their"} change into money added and market gain.</Note>}
    </> };
  }

  if (type === "perf") {
    const p = perf(accts), s = perfSeries(accts);
    const rows = s ? s.value.map((v, i) => ({ v, put: s.put[i], i })) : [];
    return { title: "Performance", body: <>
      <Card title="12 months">{s ? <div className="as-pad"><LineChart series={[{ vals: s.put, cls: "b" }, { vals: s.value }]} first={monthLabel(ctx.priorMonth)} last={monthLabel(ctx.nowMonth)} aria="Investment value against start plus money added" />
        <div className="as-legend"><span><i />Value</span><span><i className="b" />Start plus money added</span></div></div> : <div className="meta as-pad">No month-by-month history for these accounts.</div>}</Card>
      <Card title="The year"><Row title="Started at" value={fmtFull(p.start)} /><Row title="Added" value={fmtFull(p.added)} onClick={() => ctx.open("contrib")} /><Row title="Market change" sub="dividends included" value={sf(p.market)} valueTone={tone(p.market)} onClick={() => ctx.open("market")} valueSub={spc(p.ret)} />
        <Row title={<b>Now</b>} value={<b>{fmtFull(p.now)}</b>} /></Card>
      {rows.length > 0 && <Card title="Month by month"><div className="as-grid three head"><span>Month</span><span>Value</span><span>Added</span><span>Market</span></div>
        {rows.map(({ v, put, i }) => <div key={i} className="as-grid three"><span>{monthLabel(i === 0 ? ctx.priorMonth : i === 12 ? ctx.nowMonth : monthsAfterLabel(ctx.priorMonth, i))}</span><span>{fmtK(v)}</span><span>{fmtK(put - rows[0].put)}</span><span className={tone(v - put)}>{sk(v - put)}</span></div>)}</Card>}
      {p.skipped > 0 && <Note>Counts the {p.counted} account{p.counted === 1 ? "" : "s"} whose change could be split; {p.skipped} {p.skipped === 1 ? "is" : "are"} left out.</Note>}
    </> };
  }

  if (type === "paid") {
    const xs = ownedLines(lines).filter((x) => (x.l.earns ?? 0) !== 0).sort((a, b) => (b.l.earns as number) - (a.l.earns as number)), e = earnsVsCosts(lines);
    return { title: "What the assets paid", body: <>
      <Card title="Cash, last 12 months">{xs.map(({ l, i }) => <Row key={i} title={l.line} sub={["401(k)s", "IRAs and kids' accounts", "HSA"].includes(l.group) ? "stays inside the account" : "can reach your bank"} value={fmtFull(l.earns as number)} onClick={() => ctx.open(`line:${i}`)} />)}
        <Row title={<b>Total</b>} value={<b>{fmtFull(e.paid)}</b>} /></Card>
      {e.unknown > 0 && <Note>{e.unknown} account{e.unknown === 1 ? " has" : "s have"} no figure for what {e.unknown === 1 ? "it" : "they"} paid.</Note>}
    </> };
  }

  if (type === "interest") {
    const xs = debtLines(lines).filter((x) => (x.l.earns ?? 0) > 0), e = earnsVsCosts(lines);
    return { title: "What the loans charge", body: <Card title="Interest, next 12 months">{xs.map(({ l, i }) => <Row key={i} title={l.line} sub={`${pc(l.rate, 3)} on ${fmtFull(l.value)}`} value={fmtFull(l.earns as number)} onClick={() => ctx.open(`line:${i}`)} />)}
      <Row title={<b>Total</b>} value={<b>{fmtFull(e.interest)}</b>} /></Card> };
  }

  if (type === "gap") {
    const e = earnsVsCosts(lines);
    return { title: "Paid less charged", body: <>
      <Card title="The gap"><Row title="Assets paid" value={fmtFull(e.paid)} onClick={() => ctx.open("paid")} /><Row title="Loans charge" value={`−${fmtFull(e.interest)}`} onClick={() => ctx.open("interest")} />
        <Row title={<b>Difference</b>} value={<b>{sf(e.gap)}</b>} valueTone={tone(e.gap)} /></Card>
      <Card title="Only cash that can reach your bank"><Row title="Usable cash less interest" sub="income inside retirement, HSA and kids' accounts left out" value={sf(e.usable - e.interest)} valueTone={tone(e.usable - e.interest)} /></Card>
      <Note>Assets paid are the last 12 full months; loan interest is the next 12 months of each schedule. The rental counts its net before its mortgage interest, so the interest is charged once.</Note>
    </> };
  }

  if (type === "spare") {
    const rows = spareTen(lines, ctx.marginal, ctx.afterTax);
    return { title: "A spare $10,000", body: <>
      <Card title={`A year of each choice, ${ctx.afterTax ? "after" : "before"} tax`}>{rows.map((r) => <Row key={r.label} title={r.label} sub={r.note} value={fmtFull(r.value)} onClick={() => ctx.open(r.go)} />)}</Card>
      <Note>Rates are today's: each loan's rate, the savings account's interest over its balance, the brokerage's dividends over its value. After tax uses the marginal rate on your tax estimate and treats mortgage interest as deductible.</Note>
    </> };
  }

  if (type === "idle") {
    const xs = idleCash(accts);
    return { title: "Cash sitting idle", body: <Card title="By account">{xs.map((x) => <Row key={x.inv} title={acctName(accts[x.inv])} sub={`${Math.round(x.pct)}% of the account`} value={fmtFull(x.amt)} onClick={() => ctx.open(`acct:${x.inv}`)} />)}
      <Row title={<b>Total</b>} value={<b>{fmtFull(xs.reduce((a, x) => a + x.amt, 0))}</b>} /></Card> };
  }

  if (type === "acct") {
    const i = Number(arg), a = accts[i];
    if (!a) return null;
    const li = lines.findIndex((l) => l.inv === i);
    const paid = m.investment_income?.accounts.find((x) => x.kind === a.kind && x.n === a.n);
    const hist = a.series?.some((v) => v != null) ? a.series : li >= 0 ? lines[li].series : null;
    return { title: acctName(a), body: <>
      {a.history ? <AccountFlows key={key} h={a.history} name={acctName(a)} onAll={() => ctx.open(`flows:${i}`)} />
        : <Card title="Value, 12 months"><YearChart vals={hist} ctx={ctx} aria={`${acctName(a)}, 12 months`} /></Card>}
      <Card title="What changed it">
        {a.prior != null ? <Row title="A year ago" value={fmtFull(a.prior)} /> : <Row title="A year ago" value="no reading" />}
        {a.added != null ? <Row title="Added" sub="net of withdrawals" value={fmtFull(a.added)} onClick={() => ctx.open(`flows:${i}`)} /> : <Row title="Added" sub={a.why} value="not split" />}
        {a.market != null ? <Row title="Market change" sub="dividends included" value={sf(a.market)} valueTone={tone(a.market)} valueSub={spc(gainPct(a.market, a.value))} /> : a.prior != null ? <Row title="Change" value={sf(a.value - a.prior)} valueTone={tone(a.value - a.prior)} /> : null}
        <Row title={<b>Now</b>} value={<b>{fmtFull(a.value)}</b>} />
      </Card>
      <Card title="Holdings" small="tap one for detail">{holdingTable(a, ctx)}</Card>
      <Card title="Income"><Row title="Dividends and interest" sub={paid ? `${pc(paid.yield)} of its value, part of the market change` : a.earns == null ? "not known for this account" : "paid nothing in 12 months"}
        value={a.earns == null ? "–" : fmtFull(a.earns)} onClick={paid ? () => ctx.open(`divs:${i}`) : undefined} /></Card>
      <Card title="This account">{li >= 0 && <Row title="On the balance sheet" sub={lines[li].group} value={fmtFull(lines[li].value)} onClick={() => ctx.open(`line:${li}`)} />}
        {a.tracked ? <Row title="Priced" sub="units held times the day's fund prices" value={a.price_date ? shortDate(a.price_date) : "daily"} />
          : <Row title="Balance as of" value={`${a.days_old} days ago${a.days_old > 45 ? " (old)" : ""}`} />}
        {a.cash_pct >= 1 && <Row title="Held in cash" value={`${a.cash_pct.toFixed(0)}%`} valueSub={fmtFull((a.value * a.cash_pct) / 100)} />}</Card>
      {a.stale && <Note>The desk calls this balance stale. Refresh it from the account's latest statement.</Note>}
      {a.tracked && <Note>This account has no bank feed. The desk values it every day from the units held and public fund prices, counts deposits from the pay pattern checked against the account's own deposit history, and ties it to the account's site about once a month.</Note>}
    </> };
  }

  if (type === "flows") {
    const i = Number(arg), a = accts[i];
    if (!a) return null;
    if (a.history) return { title: `${acctName(a)}: money added`, body: <><AccountFlows key={key} h={a.history} name={acctName(a)} /><FlowTables h={a.history} /></> };
    return { title: `${acctName(a)}: money added`, body: <Card title="12 months" flush={false}>
      {a.by_month?.length ? <><MonthBars vals={a.by_month} labels={monthsAfter(ctx.priorMonth)} kind="add" /><Row title={<b>Total</b>} value={<b>{fmtFull(a.added ?? a.by_month.reduce((s, v) => s + v, 0))}</b>} /></> : <div className="meta">{a.why ?? "Nothing added."}</div>}</Card> };
  }

  if (type === "divs") {
    const i = Number(arg), a = accts[i], paid = a && m.investment_income?.accounts.find((x) => x.kind === a.kind && x.n === a.n);
    if (!a) return null;
    const labels = (m.investment_income?.months ?? []).map((r) => MON[Number(r.month.slice(5, 7)) - 1]?.[0] ?? "");
    return { title: `${acctName(a)}: dividends`, body: <Card title="Last 12 months" flush={false}>
      {paid ? <><MonthBars vals={paid.series} labels={labels} /><Row title={<b>Total</b>} sub={`${pc(paid.yield)} of its value`} value={<b>{fmtFull(paid.t12)}</b>} />
        <button className="btn" onClick={() => go({ tab: "spending", flow: "invest" })}>Investment income, month by month ›</button></> : <div className="meta">Paid nothing in the last 12 months.</div>}</Card> };
  }

  if (type === "fund") {
    const rows = holdingRows(accts), h = rows.find((r) => r.key === arg);
    if (!h) return null;
    const total = accts.reduce((s, a) => s + a.value, 0);
    const since = h.since && shortHistory(h.since, ctx.priorMonth);
    return { title: h.name, body: <>
      <Card title="Figures">
        <Row title="Value, all accounts" sub={h.cls} value={fmtFull(h.value)} />
        <Row title="Share of investments" value={pc(total > 0 ? h.value / total : null)} />
        <Row title={since ? `Gain since ${monShort(h.since)}` : "1-year gain"} sub="price moves only" value={h.gain == null ? "–" : sf(h.gain)} valueTone={tone(h.gain)} valueSub={spc(gainOn(h.gain, h.gainBase))} />
        {h.cost != null ? <Row title="Gain since bought" sub="from cost basis" value={sf(h.costValue - h.cost)} valueTone={tone(h.costValue - h.cost)} valueSub={spc(gainPct(h.costValue - h.cost, h.costValue))} /> : <Row title="Gain since bought" value="no cost basis on file" />}
        <Row title="Paid, last 12 months" value={h.earns == null ? "–" : fmtFull(h.earns)} valueSub={h.earns != null && h.earnsBase > 0 ? `${pc(h.earns / h.earnsBase)} yield` : undefined} />
        <Row title="Fee a year" sub="expense ratio on the value" value={h.fee == null ? "–" : fmtFull(h.fee)} />
      </Card>
      <Card title="Where it is held">{h.where.map((w) => <Row key={w.inv} title={acctName(accts[w.inv])} value={fmtFull(w.value)} onClick={() => ctx.open(`acct:${w.inv}`)} />)}</Card>
      {since && <Note>Holding-level history starts in {monthLabel(h.since.slice(0, 7))}, so these gains cover the time since then until a full year is on file.</Note>}
    </> };
  }

  if (type === "type") {
    const t = typeRows(holdingRows(accts)).find((x) => x.name === arg);
    if (!t) return null;
    return { title: t.name, body: <Card title="Holdings of this type">{t.holdings.map((h) => <Row key={h.key} title={h.name} value={fmtFull(h.value)} valueSub={h.gain == null ? undefined : sk(h.gain)} valueTone={tone(h.gain)} onClick={() => ctx.open(`fund:${h.key}`)} />)}
      <Row title={<b>Total</b>} value={<b>{fmtFull(t.value)}</b>} /></Card> };
  }

  if (type === "room") {
    const r = m.tax.room[Number(arg)];
    if (!r) return null;
    return { title: r.label, body: <>
      <Card title="This year"><Row title="Put in or planned" value={fmtFull(r.planned)} /><Row title="Limit" value={fmtFull(r.limit)} /><Row title="Room left" sub={r.note} value={fmtFull(Math.max(0, r.limit - r.planned))} />
        {r.due && <Row title="Room closes" sub={r.due.endsWith("-12-31") ? "pay deferrals must come out of a paycheck by then" : "contributions for the year can go in until then"} value={closesLabel(r.due).replace("closes ", "")} />}</Card>
      <button className="btn" onClick={() => go({ tab: "plan", sub: "tax" })}>Open the tax plan ›</button></> };
  }

  if (type === "year" && path) {
    const idx = Number(arg), sc = path.scenarios.find((s) => s.key === ctx.scen) ?? path.scenarios[0];
    if (!sc || Number.isNaN(idx)) return null;
    const now = idx < 0, g = now ? groups.map((x) => ({ name: x.name, value: x.value })) : projGroups(path, idx);
    const assets = now ? tot.owns + tot.owedToYou : sc.assets[idx], debts = now ? tot.owed : sc.debts[idx], nw = now ? tot.nw + tot.owedToYou : ctx.adjNw(sc.nw)[idx];
    return { title: `${now ? "Now" : path.months[idx].endsWith("-12") ? `End of ${path.months[idx].slice(0, 4)}` : monthLabel(path.months[idx])} · ${sc.label}`, body: <>
      <Card title="Owns">{ctx.scen === "base" && g.map((x) => <Row key={x.name} title={x.name} value={fmtFull(x.value)} onClick={() => ctx.open(`pline:g:${x.name}`)} />)}
        <Row title={<b>Total</b>} value={<b>{fmtFull(assets)}</b>} onClick={() => ctx.open("pline:assets")} /></Card>
      <Card title="Owes">{ctx.scen === "base" && ["Mortgages", "Credit cards"].map((n) => <Row key={n} title={n} value={fmtFull(now ? lines.filter((l) => l.group === n).reduce((a, l) => a + l.value, 0) : projDebt(path, idx, n))} onClick={() => ctx.open(`pline:d:${n}`)} />)}
        <Row title={<b>Total</b>} value={<b>{fmtFull(debts)}</b>} onClick={() => ctx.open("pline:debts")} /></Card>
      <Card title="Net worth"><Row title="Owns less owes" value={<b>{fmtFull(nw)}</b>} onClick={() => ctx.open("pline:nw")} /></Card>
      {ctx.scen !== "base" && <Note>The split by group is for the base case only.</Note>}
    </> };
  }

  if (type === "pline" && path) {
    const sc = path.scenarios.find((s) => s.key === ctx.scen) ?? path.scenarios[0];
    if (!sc) return null;
    const [kind, ...r] = arg.split(":"), name = r.join(":");
    let series: number[] = [], title = arg, debt = false;
    if (kind === "nw") { series = ctx.adjNw(sc.nw); title = "Net worth"; }
    else if (kind === "assets") { series = sc.assets; title = "Everything owned"; }
    else if (kind === "debts") { series = sc.debts; title = "Everything owed"; debt = true; }
    else if (kind === "g") { series = path.months.map((_, i) => projGroups(path, i).find((x) => x.name === name)?.value ?? 0); title = name; }
    else if (kind === "d") { series = path.months.map((_, i) => projDebt(path, i, name)); title = name; debt = true; }
    else return null;
    const cols = projCols(path).filter((c) => c.idx != null);
    return { title: `${title} · ${sc.label}`, body: <>
      <Card title="10 years"><div className="as-pad"><LineChart series={[{ vals: series }]} first={monthLabel(path.months[0])} last={monthLabel(path.months[path.months.length - 1])} aria={`${title} projection`} /></div></Card>
      <Card title="Year by year"><div className="as-grid three head"><span>Year</span><span>End of year</span><span>Change</span><span /></div>
        {yearEnds(path.months).map((at, y, ends) => { const v = series[at], p = y ? series[ends[y - 1]] : null; return <button key={at} className="as-grid three" onClick={() => ctx.open(`year:${at}`)}>
          <span>{path.months[at].slice(0, 4)}</span><span>{fmtK(v)}</span><span className={p == null ? "" : tone(v - p, debt)}>{p == null ? "" : sk(v - p)}</span><span>›</span></button>; })}</Card>
      {cols.length === 0 && <Note>The forecast does not reach a full year yet.</Note>}
    </> };
  }

  if (type === "rates") {
    const rs = rateLadder(lines, ctx.marginal, ctx.afterTax);
    return { title: "Rates side by side", body: <Card>{rs.map((r) => <Row key={r.key} title={r.name} sub={r.cost ? "costs" : "earns"} value={pc(r.rate, 2)} valueTone={r.cost ? "as-cost" : "as-earn"} onClick={() => ctx.open(r.go)} />)}</Card> };
  }

  if (type === "reset") {
    const idx = lines.findIndex((l) => l.side === "debt" && resetMonth(l));
    return idx >= 0 ? pageFor(`line:${idx}`, ctx) : null;
  }

  return null;
}

/** Month label for the i-th point on the 13-point year (0 = the month a year ago). */
function monthsAfterLabel(prior: string | undefined, i: number): string {
  if (!prior) return "";
  const y = Number(prior.slice(0, 4)), m = Number(prior.slice(5, 7)) - 1 + i;
  return `${y + Math.floor(m / 12)}-${String((m % 12) + 1).padStart(2, "0")}`;
}

/** The sheet over the screen: shows the page on top of the stack, with Back when there is a page under it. */
export function DrillSheet({ stack, ctx, back, close }: { stack: string[]; ctx: AssetsCtx; back: () => void; close: () => void }) {
  if (!stack.length) return null;
  const page = pageFor(stack[stack.length - 1], ctx);
  if (!page) return <Sheet title="Not available" onClose={close}><p className="note">The desk has not sent this one yet.</p></Sheet>;
  return <Sheet title={page.title} onClose={close}>
    {stack.length > 1 && <div className="as-back"><button onClick={back} aria-label="Back to the previous page">‹ Back</button></div>}
    {page.body}
  </Sheet>;
}
