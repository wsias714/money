/* Plan > Tax, the levers (Wade 12-09): the tax options that go to the desk with the plan, where the household sits against the tax
   thresholds, what extra income would cost, and every assumption the estimate rests on. All the figures are the desk's own tax engine,
   replayed on the year's inputs; this file only draws them and edits the options. The estimate itself changes at the desk's next refresh. */
import { useState } from "react";
import "./MoneyPlan.css";
import type { MoneyFile, PlanState } from "./lib/moneyTypes.ts";
import { fmtFull } from "./lib/moneyFormat.ts";
import { fmtK } from "./lib/moneyEngine.ts";
import { Sheet } from "./Chrome.tsx";
import { Fold } from "./Fold.tsx";
import { NumField } from "./MoneyAssumptions.tsx";

type Props = { m: MoneyFile; plan: PlanState; setPlan: (p: PlanState) => void };

export default function MoneyTaxLevers({ m, plan, setPlan }: Props) {
  const t = m.tax, o = t.options;
  const [kind, setKind] = useState<"ordinary" | "gain">("ordinary");
  const [open, setOpen] = useState<string | null>(null);
  if (!o && !t.thresholds && !t.assumptions) return null;
  const set = (patch: Partial<PlanState>) => setPlan({ ...plan, ...patch });
  const sales = t.sales;
  const rows = t.what_if?.[kind] ?? [];
  const asm = t.assumptions?.find((a) => a.id === open);
  const refresh = (t.assumptions ?? []).filter((a) => a.status === "refresh").length;
  return <>
    {o && <Fold title="Options that change the estimate" sub="giving, gains, backdoor Roth">
      <div className="card">
        {sales && sales.count > 0 && <div className="mo-step">
          <div className="mo-split"><span><b>Sold in a taxable account this year</b></span><b className="mo-num">{fmtFull(sales.proceeds)}</b></div>
          <div className="meta">{sales.items.map((s) => `${s.what}, ${s.date}`).join("; ")}. The estimate assumes no gain until you enter it below; the broker's gain and loss report has it.</div>
        </div>}
        <div className="mp-phone">
          <div className="mp-line"><span>Giving that itemizes this year</span><b>{fmtFull(plan.tax_charity ?? o.charity.amount)}</b></div>
          {o.gains && <div className="mp-line"><span>Capital gains realized this year</span><b>{fmtFull(plan.tax_gains ?? o.gains.amount)}</b></div>}
          <div className="meta">To change these, tell Claude or use a wide screen.</div>
        </div>
        <div className="mp-wide">
        <NumField label="Giving that itemizes this year" hint={`Counts only above ${fmtFull(o.charity.floor)} (half a percent of income)`} value={plan.tax_charity ?? o.charity.amount} min={0} max={1000000} unit="$"
          onCommit={(v) => set({ tax_charity: v })} />
        {o.gains && <NumField label="Capital gains realized this year" hint={`The plan assumes none, since you rarely sell in taxable accounts. If you sell, enter the gain; each $10,000 of long-term gain adds about ${fmtFull(o.gains.per_10k)}`} value={plan.tax_gains ?? o.gains.amount} min={0} max={10000000} unit="$"
          onCommit={(v) => set({ tax_gains: v })} />}
        </div>
        {(["tax_bd_wade", "tax_bd_julie"] as const).map((k) => <button key={k} className="mp-switch" role="switch" aria-checked={(plan[k] ?? 0) === 1} onClick={() => set({ [k]: (plan[k] ?? 0) === 1 ? 0 : 1 })}>
          <span className="mp-chk">{(plan[k] ?? 0) === 1 ? "✓" : ""}</span>
          <span><b>Backdoor Roth, {k === "tax_bd_wade" ? "Wade" : "Julie"}</b><br /><small className="meta">No tax change; it counts toward the IRA limit</small></span></button>)}
        <div className="meta">Options save with the plan (Settings shows when they are sent). The tax figures here recalculate at the desk's next refresh.</div>
      </div>
      <p className="note">{o.charity.note}</p>
    </Fold>}
    {t.thresholds && t.thresholds.length > 0 && <Fold title="Tax thresholds" sub="how far each one is">
      <div className="card flush">{t.thresholds.map((x) => <div className="mo-step" key={x.id}>
        <div className="mo-split"><span>{x.label}</span><b className="mo-num">{x.gap >= 0 ? `${fmtK(x.gap)} away` : `${fmtK(-x.gap)} past`}</b></div>
        <div className="meta">{x.id === "amt" ? `Regular tax ${fmtK(x.at)}, minimum tax ${fmtK(x.now)}. ` : `At ${fmtK(x.at)}, now ${fmtK(x.now)}. `}{x.note}</div>
      </div>)}</div>
    </Fold>}
    {t.what_if && <Fold title="What more income costs" sub={t.what_if.ordinary[0] ? `${(t.what_if.ordinary[0].rate * 100).toFixed(0)}¢ of the next dollar of pay` : undefined}>
      <div className="mo-seg" role="group" aria-label="Kind of income">
        <button aria-pressed={kind === "ordinary"} onClick={() => setKind("ordinary")}>Pay or bonus</button>
        <button aria-pressed={kind === "gain"} onClick={() => setKind("gain")}>Long-term gain</button>
      </div>
      <div className="card flush">{rows.map((r) => <div className="mo-step" key={r.extra}>
        <div className="mo-split"><span>{fmtFull(r.extra)} more</span><span><b className="mo-num">{fmtFull(r.tax)}</b> <small>{(r.rate * 100).toFixed(0)}¢ a dollar</small></span></div>
        {r.watch && <div className="meta">{r.watch}</div>}
      </div>)}</div>
      <p className="note">Federal, California, payroll and investment tax together, on top of this year's estimate. The cost climbs once the state tax cap, the business deduction and the child credit start to shrink.</p>
    </Fold>}
    {t.assumptions && t.assumptions.length > 0 && <Fold title="What the estimate assumes" sub={refresh > 0 ? `${refresh} to refresh` : undefined}>
      <div className="card flush">{t.assumptions.map((a) => <button className="mo-step tap" key={a.id} onClick={() => setOpen(a.id)} aria-label={`${a.label}: ${a.value}. Open`}>
        <div className="mo-split"><span>{a.label}</span><span>{a.value}{a.status !== "ok" && <span className={`chip ${a.status === "refresh" ? "watch" : "info"}`}>{a.status === "refresh" ? "refresh" : "watch"}</span>}</span></div>
      </button>)}</div>
    </Fold>}
    {asm && <Sheet title={asm.label} onClose={() => setOpen(null)}>
      <div className="card flush">
        <div className="mo-row"><span className="t">The estimate uses</span><span className="mo-num">{asm.value}</span></div>
        <div className="mo-row"><span className="t">Basis</span><span className="meta">{asm.basis}</span></div>
      </div>
      <p className="note">{asm.status === "refresh" ? "This figure comes from last year's return or an older source. It is refreshed when the new return or statements are read; until then the estimate is only as good as this line." : asm.status === "watch" ? "Worth a second look: the basis above says why." : "Current."}</p>
    </Sheet>}
  </>;
}
