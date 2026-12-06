import { useState } from "react";
import "./moneyScreens.css";
import type { MoneyFile, SpendLine } from "./lib/moneyTypes.ts";
import { centsSaved, fmtK, LAYER_LABEL, vsUsual, waterfallSteps } from "./lib/moneyFormat.ts";
import { assume } from "./lib/moneyEngine.ts";
import { Bar } from "./MoneyOverview.tsx";

type Per = "3m" | "12m";

function Seg<T extends string>({ label, value, set, opts }: { label: string; value: T; set: (v: T) => void; opts: [T, string][] }) {
  return <div className="mo-seg" role="group" aria-label={label}>
    {opts.map(([v, text]) => <button key={v} aria-pressed={value === v} onClick={() => set(v)}>{text}</button>)}
  </div>;
}

/** Spending per month at three horizons (12-month average, 3-month average, last 30 days), all lines and needs only, usual dashed. */
function HorizonChart({ lines }: { lines: SpendLine[] }) {
  const pick = (f: (l: SpendLine) => number, only?: (l: SpendLine) => boolean) => lines.filter(only ?? (() => true)).reduce((s, l) => s + f(l), 0);
  const isNeed = (l: SpendLine) => l.layer === "need";
  const all = [pick((l) => l.n12 / 12), pick((l) => l.n3), pick((l) => l.n30)];
  const need = [pick((l) => l.n12 / 12, isNeed), pick((l) => l.n3, isNeed), pick((l) => l.n30, isNeed)];
  const usual = pick((l) => l.usual30);
  const names = ["12 mo avg", "3 mo avg", "Last 30 days"];
  const top = Math.max(1, ...all, usual) * 1.1;
  const W = 340, H = 150, L = 20, R = 250, T = 14, B = 120;
  const x = (i: number) => L + ((R - L) * i) / 2, y = (v: number) => B - ((B - T) * v) / top;
  const path = (vs: number[]) => vs.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(" ");
  const aria = `Spending per month: ${names.map((n, i) => `${n} ${fmtK(all[i])}, needs ${fmtK(need[i])}`).join("; ")}; usual ${fmtK(usual)}`;
  return <svg className="mo-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={aria}>
    <line className="axis" x1={L} x2={R} y1={B} y2={B} />
    <line className="usual" x1={L} x2={R} y1={y(usual)} y2={y(usual)} />
    <path className="need" d={path(need)} />
    <path className="all" d={path(all)} />
    {all.map((v, i) => <circle key={`a${i}`} className="pt" cx={x(i)} cy={y(v)} r="3" />)}
    {need.map((v, i) => <circle key={`n${i}`} className="pt need" cx={x(i)} cy={y(v)} r="2.5" />)}
    {names.map((n, i) => <text key={n} x={x(i)} y={B + 16} textAnchor={i === 0 ? "start" : i === 2 ? "end" : "middle"}>{n}</text>)}
    <text x={R + 6} y={y(all[2]) + 4}>All {fmtK(all[2])}</text>
    <text x={R + 6} y={y(need[2]) + 4}>Needs {fmtK(need[2])}</text>
    <text x={R + 6} y={y(usual) - 4}>Usual {fmtK(usual)}</text>
  </svg>;
}

function LineRow({ l, band }: { l: SpendLine; band: number }) {
  const u = vsUsual(l.n30, l.usual30, band);
  const max = Math.max(l.n30, l.usual30, 1) * 1.05;
  return <div className="mo-line">
    <div className="mo-split"><span><span className="t">{l.name}</span> <span className={`chip layer-${l.layer}`}>{LAYER_LABEL[l.layer]}</span></span><span className="mo-num t">{fmtK(l.n30)}</span></div>
    <Bar value={l.n30} max={max} tone={u.state === "above" ? "warn" : ""} ticks={[l.usual30]} label={`${l.name}: ${fmtK(l.n30)} in 30 days, usual ${fmtK(l.usual30)}`} />
    <div className="mo-split meta">
      <span>usual {fmtK(l.usual30)} · 3 mo {fmtK(l.n3)}/mo · 12 mo {fmtK(l.n12)}</span>
      <span className={u.state === "above" ? "warn" : u.state === "below" ? "ok" : ""}>{u.state === "above" ? `▲ ${u.pct}% above` : u.state === "below" ? `▼ ${u.pct}% below` : "about usual"}</span>
    </div>
  </div>;
}

/** Spending: where the top line goes, short vs long term, a horizon chart and category lines with their layers. */
export function MoneySpending({ m }: { m: MoneyFile }) {
  const [per, setPer] = useState<Per>("3m");
  const [lumps, setLumps] = useState<"without" | "with">("without");
  const flow = m.top_line[per]?.[lumps === "with" ? "with_lumps" : "without_lumps"];
  const lines = [...m.spend.lines].sort((a, b) => b.n30 / Math.max(1, b.usual30) - a.n30 / Math.max(1, a.usual30));
  const last30 = m.trends.reduce((s, r) => s + r.d30, 0), usual30 = m.trends.reduce((s, r) => s + r.usual30, 0);
  const vs = last30 - usual30;
  const f3 = m.top_line["3m"].without_lumps, f12 = m.top_line["12m"].without_lumps;
  return <>
    <div className="mo-tiles t2">
      <div className="mo-tile"><span>Last 30 days</span><b>{fmtK(last30)}</b><em className={vs > 0 ? "down" : "up"}>{vs > 0 ? "+" : "−"}{fmtK(Math.abs(vs))} vs usual</em></div>
      <div className="mo-tile"><span>Saved of regular pay</span><b>{centsSaved(f3)}%</b><em>3 mo; 12 mo {centsSaved(f12)}%</em></div>
    </div>
    <h2>Where the top line goes</h2>
    <Seg label="Period" value={per} set={setPer} opts={[["3m", "Last 3 months"], ["12m", "Last 12 months"]]} />
    <Seg label="Bonus and LTIP" value={lumps} set={setLumps} opts={[["without", "Regular pay"], ["with", "With bonus and LTIP"]]} />
    {flow && flow.gross > 0 ? <>
      <div className="card flush">{waterfallSteps(flow).map((s) => <div className="mo-step" key={s.key}>
        <div className="mo-split"><span>{s.label}</span><span className="mo-num">{fmtK(s.value)} <small>{Math.round((s.value / flow.gross) * 100)}%</small></span></div>
        <Bar from={s.from} value={s.value} max={flow.gross} tone={s.kind === "total" ? "" : s.kind === "kept" ? "ok" : "muted"}
          label={`${s.label} ${fmtK(s.value)}, ${Math.round((s.value / flow.gross) * 100)} percent of gross`} />
      </div>)}</div>
      <p className="note">Of each gross dollar, about {centsSaved(flow)}¢ is saved. Monthly averages.</p>
    </> : <div className="empty">No income figures for this period.</div>}

    <h2>Short term vs long term</h2>
    {m.trends.length ? <div className="card flush">
      <table className="mo-table">
        <thead><tr><th scope="col">Per month</th><th scope="col">30 days</th><th scope="col">3 mo</th><th scope="col">12 mo</th></tr></thead>
        <tbody>{m.trends.map((r) => <tr key={r.name}>
          <th scope="row" className="t">{r.name}</th>
          <td className={r.flag ? "flag" : ""}>{r.flag && <span aria-hidden="true">▲ </span>}{fmtK(r.d30)}{r.flag && <span className="mo-sr"> (above usual {fmtK(r.usual30)})</span>}</td>
          <td>{fmtK(r.m3)}</td><td>{fmtK(r.m12)}</td>
        </tr>)}</tbody>
      </table>
      <p className="note">▲ marks 30 days running above usual.</p>
    </div> : <div className="empty">No trend figures.</div>}

    {lines.length > 0 && <>
      <h2>Spending per month</h2>
      <div className="card flush"><HorizonChart lines={lines} /></div>
    </>}

    {lines.length > 0 && <details className="more"><summary>All categories ({lines.length})</summary>
      <div className="card flush">{lines.map((l) => <LineRow key={l.key} l={l} band={assume(m).usual} />)}</div>
    </details>}
    <p className="note">Usual is the average of the six 30-day periods before this one. A category is flagged at {assume(m).usual}% above (change it in the Money app’s Settings).</p>
  </>;
}
