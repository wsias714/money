/* The figures the Money screens judge by, in one place: savings targets, how far from usual or from target
   counts as worth a flag, and the Balance floor. They live in the plan, so they save and sync like any plan edit
   (held here, sent to the desk, applied on its next tick). Facts that belong to the CFO desk are shown, not edited. */
import { useEffect, useState } from "react";
import "./moneyScreens.css";
import "./MoneyPlan.css";
import type { PlanState } from "./lib/moneyTypes.ts";
import { assume, DEFAULT_ASSUME } from "./lib/moneyEngine.ts";
import { fmtK } from "./lib/moneyFormat.ts";
import type { MoneyData } from "./lib/useMoneyData.ts";

export const clampNum = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

export function NumField({ label, hint, value, min, max, unit, onCommit }: { label: string; hint: string; value: number; min: number; max: number; unit: string; onCommit: (v: number) => void }) {
  const [txt, setTxt] = useState(String(value));
  useEffect(() => setTxt(String(value)), [value]);
  const commit = () => {
    const v = Number(txt);
    if (txt.trim() === "" || !Number.isFinite(v)) { setTxt(String(value)); return; }   // not a number: keep what was saved
    const c = clampNum(v, min, max);
    setTxt(String(c));
    if (c !== value) onCommit(c);
  };
  return <label className="mn-asm">
    <span className="mn-asm-t"><b>{label}</b><small className="meta">{hint} ({min} to {max})</small></span>
    <span className="mn-asm-in">
      <input className="ans" type="number" inputMode="decimal" min={min} max={max} value={txt} aria-label={`${label}, ${unit}`}
        onChange={(e) => setTxt(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} />
      <i>{unit}</i>
    </span>
  </label>;
}

export default function MoneyAssumptions({ d }: { d: MoneyData }) {
  const { file, plan, view, draft, status } = d;
  if (!file || !plan || !view) return <p className="note">Assumptions appear once the Money figures have loaded.</p>;
  const a = assume(view, plan);
  const set = (patch: Partial<PlanState>) => d.setPlan({ ...plan, ...patch });
  const reset = () => set({ target: 25, min_save: 15, floor_pct: DEFAULT_ASSUME.floor, usual_pct: DEFAULT_ASSUME.usual, drift_pts: DEFAULT_ASSUME.drift, cash_pct: DEFAULT_ASSUME.cash });
  return <section className="mn-assume" aria-label="Assumptions">
    <h2>Assumptions</h2>
    <NumField label="Savings-rate target" hint="Share of total compensation to save (401(k), HSA and employer deposits count as saved); “Left to spend” is measured against it" value={plan.target} min={0} max={90} unit="%" onCommit={(v) => set({ target: v })} />
    <NumField label="Never save less than" hint="Share of total compensation; the floor Balance protects before it splits the rest" value={plan.min_save} min={0} max={90} unit="%" onCommit={(v) => set({ min_save: v })} />
    <NumField label="Smallest a line can shrink to" hint="Balance never cuts a line below this share of what it is now" value={a.floor} min={0} max={100} unit="% of now" onCommit={(v) => set({ floor_pct: v })} />
    <NumField label="Spending that is out of the ordinary" hint="How far 30 days can sit from usual before it is flagged" value={a.usual} min={5} max={100} unit="%" onCommit={(v) => set({ usual_pct: v })} />
    <NumField label="Investments off target" hint="Points an asset class may drift from its target" value={a.drift} min={1} max={50} unit="points" onCommit={(v) => set({ drift_pts: v })} />
    <NumField label="Idle cash in an account" hint="Flag an account holding this share in cash" value={a.cash} min={1} max={100} unit="%" onCommit={(v) => set({ cash_pct: v })} />
    <div className="mn-asm"><span className="mn-asm-t"><b>Deferred pay on the bonus</b><small className="meta">The what-if shown in Plan, Outlook</small></span>
      <div className="mo-seg" role="group" aria-label="Deferral share">
        {([0, 10, 25, 50] as const).map((v) => <button key={v} aria-pressed={plan.deferral_pct === v} onClick={() => set({ deferral_pct: v })}>{v === 0 ? "None" : `${v}%`}</button>)}
      </div></div>
    <button className="mp-switch" role="switch" aria-checked={plan.lens} onClick={() => set({ lens: !plan.lens })}>
      <span className="mp-chk">{plan.lens ? "✓" : ""}</span><span><b>Long-term habit lens</b><br /><small className="meta">Health and memories count a bit more, habits a bit less</small></span></button>
    <button className="mp-switch" role="switch" aria-checked={plan.use} onClick={() => set({ use: !plan.use })}>
      <span className="mp-chk">{plan.use ? "✓" : ""}</span><span><b>Use my Balance budgets in the plan</b><br /><small className="meta">Spend, Overview and Outlook follow them</small></span></button>
    <div className="row"><button onClick={reset}>Put these back to the defaults</button></div>
    <div className="card mp-send">
      <div className="meta" role="status">{status || (draft ? "Edits held here, not sent yet." : "In sync with the desk.")}</div>
      {draft && <div className="row">
        <button className="primary" disabled={!d.can} onClick={d.sendNow}>Send now</button>
        <button disabled={d.sending} onClick={d.discard}>Discard my edits</button>
      </div>}
    </div>
    <h3>Set on the CFO desk</h3>
    <p className="note">
      Cash floor {fmtK(file.floor)} and ceiling {fmtK(file.ceiling)} · tax rate on the margin {(file.tax.marginal_rate * 100).toFixed(1)}% (both come from the forecast).
      Asset mix targets are in Plan, Mix. The ten spending lines and the premium-food share of groceries are in the CFO app’s <code>balance_lines.json</code>.
    </p>
  </section>;
}
