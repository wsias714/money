/* One account over time: its value as a line, with the money put in and taken out as bars under it on the same months (the desk's `history`).
   Months with no deposit record are shaded and say so; they are never drawn as zero. No inline styles (CSP). */
import { useState } from "react";
import type { AccountHistory } from "./lib/moneyTypes.ts";
import { axisMoney, niceTicks } from "./lib/moneyFormat.ts";
import { monthLabel } from "./lib/moneyAssets.ts";
import { defaultStart, flowMonths, noRecord, totalSince, yearRows } from "./lib/moneyFlows.ts";
import { Row, Seg, fmtFull, fmtK } from "./MoneyAssetsParts.tsx";

const L = 44, R = 314, VTOP = 8, VBOT = 100, FTOP = 116, FBOT = 172;

function Chart({ h, start, aria }: { h: AccountHistory; start: number; aria: string }) {
  const [pick, setPick] = useState<number | null>(null);
  const months = h.months.slice(start), n = months.length;
  const value = h.value.slice(start), inn = h.in.slice(start), out = h.out.slice(start);
  const sel = pick != null && pick >= start && pick < h.months.length ? pick - start : null;
  const slot = (R - L) / n, x = (i: number) => L + slot * (i + 0.5);
  const vals = value.filter((v): v is number => v != null);
  const ticks = vals.length ? niceTicks(Math.min(...vals), Math.max(...vals)) : [];
  const lo = ticks[0] ?? 0, span = (ticks[ticks.length - 1] ?? 1) - lo || 1;
  const y = (v: number) => VBOT - ((v - lo) / span) * (VBOT - VTOP);
  const maxIn = Math.max(0, ...inn.map((v) => v ?? 0)), maxOut = Math.max(0, ...out.map((v) => v ?? 0));
  const scale = (FBOT - FTOP) / (maxIn + maxOut || 1), zero = maxIn + maxOut ? FTOP + maxIn * scale : FBOT;
  const bar = (v: number) => Math.max(2, v * scale), w = Math.max(1.4, slot * 0.68);
  const points = value.map((v, i) => (v == null ? null : `${x(i).toFixed(1)},${y(v).toFixed(1)}`)).filter(Boolean).join(" ");
  let end = n - 1;
  while (end > 0 && value[end] == null) end--;
  const jans = months.map((m, i) => (m.endsWith("-01") && x(i) > L + 50 && x(i) < R - 72 ? i : -1)).filter((i) => i >= 0);
  const at = sel != null ? start + sel : null;
  return <>
    <svg className="as-flow" viewBox="0 0 320 188" role="img" aria-label={aria}>
      {ticks.map((t) => <g key={t}><line className="grid" x1={L} x2={R} y1={y(t)} y2={y(t)} /><text x={L - 5} y={y(t) + 3.5} textAnchor="end">{axisMoney(t, ticks[1] - ticks[0])}</text></g>)}
      {noRecord(h, start).map(([a, b]) => { const left = x(a - start) - slot / 2, wide = slot * (b - a + 1); return <g key={a}>
        <rect className="none" x={left} y={FTOP} width={wide} height={FBOT - FTOP} />
        {wide >= 56 && <text x={left + wide / 2} y={(FTOP + FBOT) / 2 + 3.5} textAnchor="middle">no record</text>}
      </g>; })}
      {inn.map((v, i) => (v ? <rect key={`i${i}`} className="in" x={x(i) - w / 2} y={zero - bar(v)} width={w} height={bar(v)} rx="1" /> : null))}
      {out.map((v, i) => (v ? <rect key={`o${i}`} className="out" x={x(i) - w / 2} y={zero} width={w} height={bar(v)} rx="1" /> : null))}
      <line className="base" x1={L} x2={R} y1={zero} y2={zero} />
      {maxIn > 0 && <text x={L - 5} y={FTOP + 7} textAnchor="end">{fmtK(maxIn)}</text>}
      {maxOut > 0 && <text x={L - 5} y={FBOT} textAnchor="end">−{fmtK(maxOut)}</text>}
      <polyline points={points} />
      {vals.length > 0 && <circle cx={x(end)} cy={y(value[end] as number)} r="3" />}
      {jans.map((i) => <text key={i} x={x(i)} y="185" textAnchor="middle">{months[i].slice(0, 4)}</text>)}
      <text x={L} y="185">{monthLabel(months[0])}</text><text x={R} y="185" textAnchor="end">{monthLabel(months[n - 1])}</text>
      {sel != null && <line className="pick" x1={x(sel)} x2={x(sel)} y1={VTOP} y2={FBOT} />}
      {months.map((m, i) => <rect key={m} className="hit" x={x(i) - slot / 2} y={VTOP} width={slot} height={FBOT - VTOP} onPointerDown={() => setPick(start + i)} onPointerEnter={() => setPick(start + i)} />)}
    </svg>
    <p className="as-readout" aria-live="polite">{at == null ? "Touch a month for its figures." : <>
      <b>{monthLabel(h.months[at])}</b> · value {h.value[at] == null ? "no reading" : fmtFull(h.value[at] as number)} · {h.in[at] == null ? "no deposit record" : <>
        put in {fmtFull(h.in[at] as number)}{h.out[at] ? ` · taken out ${fmtFull(h.out[at] as number)}` : ""}</>}</>}</p>
  </>;
}

const without = (gaps: string[]) => (gaps.length === 1 ? `without ${monthLabel(gaps[0])}, which has no record` : `without ${gaps.length} months that have no record`);

/** The chart with its range switch, legend, totals and what is missing. `onAll` opens every year and month. */
export function AccountFlows({ h, name, onAll }: { h: AccountHistory; name: string; onAll?: () => void }) {
  const near = defaultStart(h);
  const [range, setRange] = useState<"near" | "all">("near");
  const start = range === "all" ? 0 : near;
  const n = h.months.length, last12 = Math.max(0, n - 12), last24 = Math.max(0, n - 24);
  const record = h.from != null;
  const since = record && h.from! > h.months[0] ? h.from! : h.months[0];
  const sums: [string, number][] = [["Put in, last 12 months", last12], ["Put in, last 24 months", last24]];
  if (record && near < last24) sums.push([`Put in since ${monthLabel(since)}`, near]);
  const took = totalSince(h, "out", near);
  return <>
    <h2>Value and deposits</h2>
    <div className="card flush">
      {near > 0 && <div className="as-pad"><Seg value={range} onPick={setRange} label="How far back" options={[["near", `Since ${monthLabel(h.months[near])}`], ["all", `Since ${monthLabel(h.months[0])}`]]} /></div>}
      <div className="as-pad">
        <Chart h={h} start={start} aria={`${name}: value and deposits from ${monthLabel(h.months[start])}`} />
        <div className="as-legend"><span><i />Value</span>{record && <span><i className="in" />Put in</span>}{(took.total ?? 0) > 0 && <span><i className="out" />Taken out</span>}{noRecord(h, start).length > 0 && <span><i className="none" />No record</span>}</div>
      </div>
      {!record ? <Row title="Deposits" value="no record" /> : <>
        {sums.map(([label, from]) => { const t = totalSince(h, "in", from); const short = t.gaps.length > 0;
          // before the record starts there is nothing to add up, so a longer window says where its figure begins
          const sub = [short ? (t.gaps[0] < h.from! ? `record starts ${monthLabel(h.from)}` : without(t.gaps)) : null, t.employer > 0 ? `${fmtFull(t.employer)} from the employer` : null].filter(Boolean).join(" · ");
          return <Row key={label} title={label} sub={sub || undefined} value={t.total == null ? "not known" : fmtFull(t.total)} />; })}
        {(took.total ?? 0) > 0 && <Row title={`Taken out since ${monthLabel(since)}`} value={fmtFull(took.total as number)} />}
        {onAll && <Row title="Every year and month" value="" onClick={onAll} />}
      </>}
    </div>
    {(h.note || h.fill || (record && !h.opened)) && <p className="note">{[record && !h.opened ? `The deposit record starts ${monthLabel(h.from)}.` : null, h.note, h.fill].filter(Boolean).join(" ")}</p>}
  </>;
}

/** Every year and every month with money in or out. */
export function FlowTables({ h }: { h: AccountHistory }) {
  const years = yearRows(h), months = flowMonths(h);
  return <>
    <h2>By year</h2>
    <div className="card flush">{years.length ? years.map((r) => <Row key={r.year} title={r.year}
      sub={[r.part ? "part of the year on record" : null, r.employer > 0 ? `${fmtFull(r.employer)} from the employer` : null, r.end != null ? `ended at ${fmtFull(r.end)}` : null].filter(Boolean).join(" · ").replace("ended at", r.year === h.months[h.months.length - 1].slice(0, 4) ? "now" : "ended at")}
      value={fmtFull(r.in as number)} valueSub={r.out ? `${fmtFull(r.out)} taken out` : undefined} />) : <div className="meta as-pad">No record of deposits.</div>}</div>
    {months.length > 0 && <><h2>By month</h2>
      <div className="card flush">{months.map((r) => <Row key={r.month} title={monthLabel(r.month)} value={r.in ? fmtFull(r.in) : `−${fmtFull(r.out)}`}
        valueSub={r.in && r.out ? `${fmtFull(r.out)} taken out` : !r.in ? "taken out" : undefined} />)}</div></>}
  </>;
}
