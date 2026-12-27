/* Assets > Investments, the mix against its targets (it was Plan > Mix until 12-25). Targets are typed only after "Edit targets"; they save with the plan. */
import { useState } from "react";
import "./MoneyPlan.css";
import type { MoneyFile, PlanState } from "./lib/moneyTypes.ts";
import { allocationFlags, allocGroups, assume } from "./lib/moneyEngine.ts";
import { fmtK } from "./lib/moneyFormat.ts";
import { Bar } from "./MoneyOverview.tsx";
import { Fold } from "./Fold.tsx";

export default function MoneyMix({ m, plan, setPlan }: { m: MoneyFile; plan: PlanState; setPlan: (p: PlanState) => void }) {
  const [edit, setEdit] = useState(false);
  const cls = m.allocation.classes, groups = allocGroups(m), total = cls.reduce((s, c) => s + c.value, 0), flags = allocationFlags(m, plan), a = assume(m, plan);
  if (!cls.length) return null;
  const setT = (name: string, s: string) => {
    const v = Number(s), next = { ...plan.mix_targets };
    if (s.trim() === "" || !Number.isFinite(v)) delete next[name]; else next[name] = Math.max(0, Math.min(100, v));
    setPlan({ ...plan, mix_targets: next });
  };
  const row = (c: { name: string; value: number }) => {
    const have = total > 0 ? (c.value / total) * 100 : 0, t = plan.mix_targets[c.name], off = t != null && Math.abs(have - t) >= a.drift;
    return <div className="mo-step" key={c.name}>
      <div className="mo-split"><span>{c.name}</span><span className="mo-num">{have.toFixed(0)}%{t != null && <small> of {t}%</small>} · {fmtK(c.value)}</span></div>
      <Bar value={have} max={100} tone={off ? "warn" : ""} ticks={t != null ? [t] : []} label={`${c.name}: ${have.toFixed(0)}%${t != null ? `, target ${t}%` : ""}`} />
      {edit && <label className="mp-tgt">Target %<input className="ans" type="number" inputMode="numeric" aria-label={`${c.name} target percent`} value={t ?? ""} placeholder="none" onChange={(e) => setT(c.name, e.target.value)} /></label>}
    </div>;
  };
  return <section id="mix" className="mp">
    <h2>Mix<small>{Object.keys(plan.mix_targets ?? {}).length ? "the mark is your target" : "no targets set"}</small></h2>
    <div className="card">{(groups.length ? groups : cls.slice(0, 8)).map(row)}</div>
    {flags.length > 0 && <Fold title="Off target or in cash" sub={`${flags.length}`}><div className="card">{flags.map((f) => <div className="mo-step" key={f.id}>{f.text}</div>)}</div></Fold>}
    <button className="wide" aria-expanded={edit} onClick={() => setEdit(!edit)}>{edit ? "Done" : "Edit targets"}</button>
    {groups.length > 0 && <Fold title="By class" sub={`${cls.length} classes`}><div className="card">{cls.map(row)}</div></Fold>}
    <p className="note">Flagged at {a.drift} points off target, or {a.cash}% or more of an account in cash. Change those in Settings.</p>
  </section>;
}
