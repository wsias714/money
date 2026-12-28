/** One budget as a slider, with what was actually spent and what other households spend marked on the same scale. The figure follows the
 *  finger; it is saved when the finger lifts. */
import { useState } from "react";
import { fmtFull, fmtK } from "./lib/moneyFormat.ts";

export interface Mark { key: "mine" | "size" | "top"; label: string; value: number }
export const sliderMax = (values: number[]) => {
  const top = Math.max(1000, ...values) * 1.25, unit = top > 40000 ? 10000 : top > 10000 ? 5000 : 1000;
  return Math.ceil(top / unit) * unit;
};

export default function BudgetSlider({ label, value, marks, onSet }: { label: string; value: number; marks: Mark[]; onSet: (v: number) => void }) {
  const [drag, setDrag] = useState<number | null>(null);
  const shown = drag ?? value, max = sliderMax([value, ...marks.map((m) => m.value)]);
  const done = () => { if (drag != null && drag !== value) onSet(drag); setDrag(null); };
  // the thumb's centre travels half a thumb inside each end, so a mark sits where the thumb would
  const at = (v: number) => { const p = Math.min(1, Math.max(0, v / max)); return `calc(${p * 100}% + ${(0.5 - p) * 26}px)`; };
  return <div className="bud">
    <div className="bud-head"><b className="mo-num">{fmtFull(shown)}</b><span className="meta">a year · {fmtK(shown / 12)} a month</span></div>
    <div className="bud-track">
      {marks.map((m) => <i key={m.key} className={`bud-mark ${m.key}`} style={{ left: at(m.value) }} aria-hidden="true" />)}
      <input type="range" min={0} max={max} step={100} value={shown} aria-label={`${label}: budget a year`} aria-valuetext={`${fmtFull(shown)} a year`}
        onChange={(e) => setDrag(Number(e.target.value))} onPointerUp={done} onTouchEnd={done} onKeyUp={done} onBlur={done} />
    </div>
    <div className="bud-key">{marks.map((m) => <span key={m.key}><i className={`bud-mark ${m.key}`} />{m.label} {fmtK(m.value)}</span>)}</div>
  </div>;
}
