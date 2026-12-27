/* Assets > Projection: the desk's 10-year net worth forecast (src/net_worth.py) in three cases, the balance sheet it implies, the round numbers it passes and what it assumes.
   The split by group exists for the base case only; the other two cases are totals. Plans can be taken off it, as on the Plan screen. */
import { milestones, monthLabel, OWED, projCols, projDebt, projGroups, resetMonth, sheetGroups, totals } from "./lib/moneyAssets.ts";
import { yearEnds } from "./lib/moneyNetWorth.ts";
import type { AssetsCtx, ScenKey } from "./MoneyAssetsDrill.tsx";
import { LineChart, Row, Seg, fmtFull, fmtK, pc, sk } from "./MoneyAssetsParts.tsx";
import { Why } from "./Fold.tsx";

const CASES: [ScenKey, string][] = [["cautious", "Cautious"], ["base", "Base"], ["strong", "Strong"]];

export function ProjectView({ A, scen, setScen, withPlans, setWithPlans, delta }: { A: AssetsCtx; scen: ScenKey; setScen: (s: ScenKey) => void; withPlans: boolean; setWithPlans: (b: boolean) => void; delta: number[] }) {
  const { m, lines, path } = A;
  if (!path || !path.scenarios.length) return <div className="empty">The 10-year forecast arrives with the next update from the desk.</div>;
  const tot = totals(lines, m.net_worth?.change_12m), groups = sheetGroups(lines);
  const sc = path.scenarios.find((s) => s.key === scen) ?? path.scenarios[0];
  const plansOn = delta.some((d) => d !== 0), use = plansOn && withPlans;
  const nwOf = (s: typeof sc) => s.nw.map((v, i) => v - (use ? delta[i] ?? 0 : 0));
  const past = path.hist.length > 1 ? path.hist : [], ahead = (v: number[]): (number | null)[] => [...past.map((h, i) => (i === past.length - 1 ? h : null)), ...v];   // each case starts from the last actual month
  const main = nwOf(sc), cols = projCols(path), base = scen === "base";
  const nowNw = tot.nw + tot.owedToYou;
  const endIdx = path.months.length - 1, last = main[endIdx];
  const others = path.scenarios.filter((s) => s.key !== sc.key);
  const mil = milestones(main, path.months, nowNw);
  const reset = lines.findIndex((l) => l.side === "debt" && resetMonth(l));
  const years = path.months.length / 12;
  const owedRow = base ? path.base_groups[OWED] : undefined;
  const open = A.open;
  const at = (c: { idx: number | null }, f: (idx: number) => number, now: number) => (c.idx == null ? now : f(c.idx));
  const rows: { label: string; key: string; f: (i: number) => number; now: number; total?: boolean }[] = [];
  if (base) {
    for (const g of groups) rows.push({ label: g.name, key: `g:${g.name}`, f: (i) => projGroups(path, i).find((x) => x.name === g.name)?.value ?? 0, now: g.value });
    if (owedRow) rows.push({ label: "Pay owed to you", key: `g:${OWED}`, f: (i) => owedRow[i] ?? 0, now: tot.owedToYou });
  }
  const owed: { label: string; key: string; f: (i: number) => number; now: number }[] = base ? ["Mortgages", "Credit cards"].map((n) => ({ label: n, key: `d:${n}`, f: (i: number) => projDebt(path, i, n), now: lines.filter((l) => l.group === n).reduce((a, l) => a + l.value, 0) })) : [];
  const cell = (v: number, k: string) => <span key={k}>{fmtK(v)}</span>;
  return <>
    <h2>Net worth, {years} years<small>{sc.label} case</small></h2>
    <div className="card flush">
      <div className="as-pad"><Seg value={scen} options={CASES.filter(([k]) => path.scenarios.some((s) => s.key === k))} onPick={setScen} label="Case" />
        <small className="meta">{sc.label} case, {monthLabel(path.months[endIdx])}</small><span className="as-big">{fmtFull(last)}</span>
        <LineChart series={[...others.map((s) => ({ vals: ahead(nwOf(s)), cls: "b" as const })), ...(past.length ? [{ vals: past, cls: "h" as const }] : []), { vals: ahead(main) }]} mark={past.length ? past.length - 1 : undefined} first={monthLabel(past.length ? path.hist_months[0] : path.months[0])} last={monthLabel(path.months[endIdx])} aria="Net worth, actual and then projected in three cases" />
        <div className="as-legend">{past.length > 0 && <span><i className="h" />Actual to {monthLabel(path.hist_months[past.length - 1])}</span>}<span><i />{sc.label}</span><span><i className="b" />Other cases</span></div>
        <small className="meta">{path.scenarios.map((s) => `${s.label} ${fmtK(nwOf(s)[endIdx])}`).join(" · ")}</small>
        {plansOn && <label className="nw-plans"><input type="checkbox" checked={withPlans} onChange={(e) => setWithPlans(e.target.checked)} /> Take my plans off it <span className="meta">({fmtK(Math.abs(delta[endIdx] ?? 0))} by the end)</span></label>}
      </div>
    </div>

    <h2>Projected balance sheet<small>tap a line or a year</small></h2>
    <div className="card flush">
      <div className="as-grid proj head"><span /> {cols.map((c) => <button key={c.label} onClick={() => open(`year:${c.idx ?? -1}`)} aria-label={`${c.label}: open the whole balance sheet`}>{c.label} ›</button>)}</div>
      {rows.map((r) => <button key={r.key} className="as-grid proj" onClick={() => open(`pline:${r.key}`)} aria-label={`${r.label} over the years. Open`}><span>{r.label}</span>{cols.map((c) => <span key={c.label}>{fmtK(at(c, r.f, r.now))}</span>)}</button>)}
      <button className="as-grid proj total" onClick={() => open("pline:assets")}><span>Owned</span>{cols.map((c) => cell(c.idx == null ? tot.owns + tot.owedToYou : sc.assets[c.idx], c.label))}</button>
      {owed.map((r) => <button key={r.key} className="as-grid proj" onClick={() => open(`pline:${r.key}`)} aria-label={`${r.label} over the years. Open`}><span>{r.label}</span>{cols.map((c) => <span key={c.label}>{fmtK(at(c, r.f, r.now))}</span>)}</button>)}
      <button className="as-grid proj total" onClick={() => open("pline:debts")}><span>Owed</span>{cols.map((c) => cell(c.idx == null ? tot.owed : sc.debts[c.idx], c.label))}</button>
      <button className="as-grid proj total" onClick={() => open("pline:nw")}><span>Net worth</span>{cols.map((c) => cell(c.idx == null ? nowNw : main[c.idx], c.label))}</button>
    </div>
    {!base && <p className="note">The split by group is shown for the base case; the other cases are totals.</p>}

    {(mil.length > 0 || reset >= 0) && <>
      <h2>Along the way</h2>
      <div className="card flush">
        {mil.map((x) => <Row key={x.at} title={`Net worth passes ${fmtK(x.at)}`} value={monthLabel(x.month)} onClick={() => open(`year:${yearEnds(path.months).find((i) => i >= path.months.indexOf(x.month)) ?? endIdx}`)} />)}
        {reset >= 0 && <Row title={`${lines[reset].line}: the rate can reset`} sub={`${pc(lines[reset].rate, 3)} today`} value={resetMonth(lines[reset]) ?? ""} onClick={() => open(`line:${reset}`)} />}
      </div>
    </>}

    <h2>What it assumes</h2>
    <div className="card flush">
      <Row title="Investments grow" sub="a year" value={`${sc.invest}%`} />
      <Row title="Homes grow" sub="a year" value={sc.home == null ? "their own rates" : `${sc.home}%`} />
      {(path.owed_now ?? 0) > 0 && <Row title="Pay owed to you" sub="counted until it lands, then it is cash" value={fmtFull(path.owed_now ?? 0)} onClick={() => open(`group:${OWED}`)} />}
    </div>
    <div className="card">{(m.balance_sheet.notes ?? []).map((n, i) => <p className="note nw-note" key={i}>{n}</p>)}</div>
    <Why>An estimate from today's balances and the desk's cash forecast, not a promise. {tot.change != null ? `Over the last year net worth moved ${sk(tot.change)}.` : ""}</Why>
  </>;
}
