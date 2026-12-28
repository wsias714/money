/** "Am I fine this month?": the month's plan as one bar, what is spent filled in, and a mark where spending usually is by this date. */
import "./pictures.css";
import { fmtK, shortDate } from "./lib/moneyFormat.ts";

export interface Month { through: string; spent: number; target: number; expected: number; movers: { name: string; diff: number }[] }

export default function MonthRuler({ v }: { v: Month }) {
  const diff = v.spent - v.expected, on = Math.abs(diff) < v.target * 0.02, over = diff > 0 && !on;   // within 2% of the month is on pace
  const max = Math.max(v.target, v.spent, v.expected, 1), pct = (x: number) => `${Math.max(0, Math.min(100, (x / max) * 100))}%`;
  const days = new Date(Number(v.through.slice(0, 4)), Number(v.through.slice(5, 7)), 0).getDate(), left = v.target - v.spent;
  return <>
    <span className="mr-say">{on ? <><em>On pace.</em> About where you usually are by {shortDate(v.through)}.</>
      : over ? <><em className="over">Running over.</em> {fmtK(diff)} past your usual by {shortDate(v.through)}.</>
        : <><em>Yes.</em> {fmtK(-diff)} under your usual by {shortDate(v.through)}.</>}</span>
    <span className="mr-track" role="img" aria-label={`Spent ${fmtK(v.spent)} of ${fmtK(v.target)}; usually ${fmtK(v.expected)} by now`}>
      <span className={`mr-fill${over ? " over" : ""}`} style={{ width: pct(v.spent) }} />
      <span className="mr-mark" style={{ left: pct(v.expected) }} />
    </span>
    <span className="mr-ends"><span>{fmtK(v.spent)} spent, day {Number(v.through.slice(8, 10))} of {days}</span><span>{left >= 0 ? `${fmtK(left)} left of ${fmtK(v.target)}` : `${fmtK(-left)} past ${fmtK(v.target)}`}</span></span>
    {v.movers.length > 0 && <span className="meta block">Moved it: {v.movers.map((m) => `${m.name} ${m.diff > 0 ? "+" : "−"}${fmtK(Math.abs(m.diff))}`).join(" · ")}</span>}
  </>;
}
