/** The household's income as the Income screen holds it: the desk's figure for each source, a figure of his own in its place, and gifts.
 *  `withIncome` moves the year totals and the forecast's cash by the difference. Tax on a changed figure is taken at the desk's marginal
 *  rate (an estimate, not a new tax calculation); a gift is untaxed and is not pay. Pure, so node can test it. */
import type { Gift, MoneyFile, PlanState } from "./moneyTypes.ts";

export const SOURCES = [["salary", "Salary"], ["bonus", "Cash bonus"], ["ltip", "LTIP"], ["ncpt", "NCPT pay and 401(k)"], ["awt", "AWT rental, net"], ["invest", "Dividends and interest"]] as const;
export type Source = (typeof SOURCES)[number][0];
type Year = MoneyFile["year"];

export const adjKey = (year: string, source: Source) => `${year}.${source}`;
export const marginal = (m: MoneyFile): number => { const r = Number(m.tax?.marginal_rate) || 0; return r > 1 ? r / 100 : r; };
/** How much of a year's change lands in a month: the bonus in December, LTIP in March, the rest evenly. */
const share = (source: Source, month: string) => (source === "bonus" ? Number(month.slice(5, 7) === "12") : source === "ltip" ? Number(month.slice(5, 7) === "03") : 1 / 12);

/** Each changed source of a year, as the difference from the desk's figure, before tax. */
function changes(y: Year, plan: PlanState): [Source, number][] {
  return y.parts ? SOURCES.flatMap(([k]): [Source, number][] => {
    const mine = plan.income_adj?.[adjKey(y.label, k)];
    return mine == null || mine === y.parts![k] ? [] : [[k, mine - y.parts![k]]];
  }) : [];
}

const live = (plan: PlanState): Gift[] => (plan.gifts ?? []).filter((g) => g.on && g.amt > 0);

export function withIncome(m: MoneyFile, plan: PlanState | undefined): MoneyFile {
  if (!plan) return m;
  const rate = marginal(m), gifts = live(plan);
  const years = [m.year, m.next_year].filter((y): y is Year => !!y?.parts);
  const changed = new Map(years.map((y) => [y.label, changes(y, plan)]));
  if (!gifts.length && ![...changed.values()].some((c) => c.length)) return m;

  const year = (y: Year): Year => {
    const delta = changed.get(y.label) ?? [], gift = gifts.filter((g) => g.ym.startsWith(y.label)).reduce((s, g) => s + g.amt, 0);
    if (!delta.length && !gift) return y;
    const gross = delta.reduce((s, [, v]) => s + v, 0), net = gross * (1 - rate) + gift;
    const parts = y.parts && { ...y.parts, ...Object.fromEntries(delta.map(([k, v]) => [k, y.parts![k] + v])), taxes: y.parts.taxes + gross * rate };
    const income = y.income_net + net, saved = y.saved_base + net;
    return { ...y, parts, income_net: income, saved_base: saved, rate_base: income ? saved / income : 0,
      ...(y.comp_regular != null ? { comp_regular: y.comp_regular + gross } : {}) };
  };

  const months = m.forecast?.months ?? [], first = months[0]?.month ?? "", now = String(m.current?.month ?? "");
  const flow = (month: string) => (changed.get(month.slice(0, 4)) ?? []).reduce((s, [k, v]) => s + v * (1 - rate) * share(k, month), 0)
    + gifts.filter((g) => g.ym === month).reduce((s, g) => s + g.amt, 0);
  // a gift in the month in progress, before the forecast's first month, is cash the forecast starts with
  let cum = gifts.filter((g) => now && g.ym >= now && g.ym < first).reduce((s, g) => s + g.amt, 0);
  const forecast = months.map((r) => { const f = flow(r.month); cum += f; return { ...r, cash: r.cash + cum, net_worth: r.net_worth + cum, net_flow: r.net_flow + f }; });

  let arrivals = m.income?.arrivals ?? [];
  for (const [label, delta] of changed) for (const [k, v] of delta) {
    if (k !== "bonus" && k !== "ltip") continue;
    const kind = k === "bonus" ? "Bonus" : "LTIP", at = arrivals.findIndex((a) => a.kind === kind && a.month.startsWith(label));
    if (at >= 0) arrivals = arrivals.map((a, i) => (i === at ? { ...a, gross: a.gross + v, net: a.net + v * (1 - rate) } : a));
  }
  const coming = gifts.filter((g) => g.ym >= (now || first)).map((g) => ({ month: g.ym, kind: "Gift" as const, gross: g.amt, net: g.amt }));
  arrivals = [...arrivals, ...coming].sort((a, b) => a.month.localeCompare(b.month));

  return { ...m, year: year(m.year), ...(m.next_year ? { next_year: year(m.next_year) } : {}),
    forecast: { ...m.forecast, months: forecast }, income: { ...m.income, arrivals } };
}
