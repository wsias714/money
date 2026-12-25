/* The Outlook dials: a what-if laid over the file and the saved plan, so every figure on the screen is worked out the same way
   as the real one. Nothing here is saved. Pure. */
import type { MoneyFile, PlanState } from "./moneyTypes.ts";
import { atCase, type Case } from "./moneyEngine.ts";

export interface WhatIf {
  spend: -1 | 0 | 1;                 // a tenth less, usual, a tenth more
  cost: Case;                        // every project payment at its low, likely or high figure
  on: Record<string, boolean>;       // a project ("p:id") or your own plan ("m:id") counted or not, where that differs from the saved plan
  buy: number; buyAt: number }       // spend this much, in this month (0 = the month in progress)
export const NO_WHATIF: WhatIf = { spend: 0, cost: "likely", on: {}, buy: 0, buyAt: 1 };
export const isWhatIf = (w: WhatIf) => w.spend !== 0 || w.cost !== "likely" || w.buy > 0 || Object.keys(w.on).length > 0;

export const SPEND_STEP = 0.1;
/** What a tenth of usual spending is, a month. */
export const spendStep = (m: MoneyFile): number => ((m.spend?.usual_year || m.next_year?.usual_spend || m.year?.usual_spend || 0) * SPEND_STEP) / 12;

/** The amounts the purchase dial steps through. */
export const BUY_STEPS = [0, 1000, 2500, 5000, 7500, 10000, 15000, 20000, 25000, 30000, 40000, 50000, 75000, 100000, 150000, 200000];
export const stepBuy = (v: number, dir: 1 | -1): number =>
  (dir > 0 ? BUY_STEPS.find((x) => x > v) : [...BUY_STEPS].reverse().find((x) => x < v)) ?? v;

/** Count something or not; back at what the saved plan says, the dial is off again. */
export function toggle(w: WhatIf, key: string, saved: boolean): WhatIf {
  const now = w.on[key] ?? saved, { [key]: _gone, ...rest } = w.on;
  return { ...w, on: !now === saved ? rest : { ...rest, [key]: !now } };
}

export function applyWhatIf(m: MoneyFile, plan: PlanState, w: WhatIf): { m: MoneyFile; plan: PlanState } {
  if (!isWhatIf(w)) return { m, plan };
  const step = w.spend * spendStep(m), months = m.forecast?.months ?? [];
  const inYear = (label: string) => months.filter((r) => r.month.startsWith(label)).length;
  const year = <T extends { label: string; usual_spend: number }>(y: T): T => ({ ...y, usual_spend: y.usual_spend + step * inYear(y.label) });
  return {
    m: { ...m, year: year(m.year), next_year: m.next_year && year(m.next_year),
      forecast: { months: step ? months.map((r, i) => ({ ...r, cash: r.cash - step * (i + 1), net_worth: r.net_worth - step * (i + 1), net_flow: r.net_flow - step })) : months },
      project_plans: m.project_plans?.map((p) => {
        const on = w.on[`p:${p.id}`];
        return { ...atCase(p, w.cost), status: on == null ? p.status : on ? "active" as const : "idea" as const };
      }) },
    plan: { ...plan, plans: [...plan.plans.map((x) => ({ ...x, on: w.on[`m:${x.id}`] ?? x.on })),
      ...(w.buy > 0 ? [{ id: -1, name: "What if you spend", amt: w.buy, m: Math.max(0, w.buyAt - 1), ym: w.buyAt === 0 ? m.current?.month ?? months[0]?.month : months[w.buyAt - 1]?.month, on: true }] : [])] },
  };
}
