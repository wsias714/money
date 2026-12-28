// Every project in one list: the charges tagged to it (from the desk's groups and projects) beside its money plan, if it has one.
import type { Money } from "./snapshot.ts";
import type { ProjectPlan, SheetRule } from "./moneyTypes.ts";

export interface ProjectCharge { date: string; merchant: string; amount: number | null; total: number }
export interface ProjectRow { key: string; name: string; own: boolean; plan?: ProjectPlan; spent: number; n: number; toPay: number; toCome: number; charges: ProjectCharge[] }

const left = (p: ProjectPlan, incoming: boolean) => p.lines.filter((x) => !!x.in === incoming).reduce((s, x) => s + x.remaining, 0);

/** Projects with a plan or a charge, and every group made on the phone (an empty one can still be renamed or deleted). */
export function projectRows(links: Money["links"], plans: ProjectPlan[]): ProjectRow[] {
  const live = plans.filter((p) => p.status !== "dropped"), used = new Set<string>(), rows: ProjectRow[] = [];
  for (const t of links?.targets ?? []) {
    const s = links?.spent.find((x) => x.key === t.key), plan = live.find((p) => p.spend_key === t.key);
    if (plan) used.add(plan.id);
    if (!plan && !t.own && !(s?.n)) continue;
    const spent = s?.amount ?? 0;
    let total = spent;   // the newest charge carries the whole total; each older one the total as it stood then
    const charges = (s?.rows ?? []).map((r) => { const c = { ...r, total }; total = Math.round((total - (r.amount ?? 0)) * 100) / 100; return c; });
    // a plan line marked paid with no bank charge behind it still counts as spent
    rows.push({ key: t.key, name: plan?.name ?? t.label, own: !!t.own, plan, n: s?.n ?? 0, spent: Math.max(spent, plan?.paid ?? 0),
      toPay: plan ? left(plan, false) : 0, toCome: plan ? left(plan, true) : 0, charges });
  }
  for (const p of live) if (!used.has(p.id)) rows.push({ key: `plan:${p.id}`, name: p.name, own: false, plan: p, spent: p.paid, n: 0, toPay: left(p, false), toCome: left(p, true), charges: [] });
  const done = (r: ProjectRow) => (r.plan?.status === "done" ? 1 : 0);
  return rows.sort((a, b) => done(a) - done(b) || (b.spent + b.toPay) - (a.spent + a.toPay));
}

/** A plan that is being planned for (it has payments ahead, or is an idea). Anything else is only a tag on charges: a group with no plan,
 *  or a plan that is finished. */
export const isPlanned = (r: ProjectRow): boolean => r.plan?.status === "active" || r.plan?.status === "idea";

/** The group keys behind the planned projects, to list them apart from plain tags where a charge is filed. */
export const plannedKeys = (plans: ProjectPlan[] | undefined): Set<string> =>
  new Set((plans ?? []).filter((p) => (p.status === "active" || p.status === "idea") && p.spend_key).map((p) => p.spend_key!));

/** A rule's conditions in words, the parts after its category. */
export function ruleText(r: SheetRule): string {
  const amount = r.min && r.max ? `amount ${r.min} to ${r.max}` : r.min ? `amount at least ${r.min}` : r.max ? `amount at most ${r.max}` : "";
  return [r.match ? `"${r.match.replace(/"/g, "")}"` : "any merchant", r.from ? `on ${r.from}` : "", r.bank ? `at ${r.bank}` : "", amount, r.sign ? r.sign.toLowerCase() : ""].filter(Boolean).join(" · ");
}

/** The sheet's rules that mention every word typed, grouped by category (A to Z), sheet order within one. */
export function ruleGroups(rules: SheetRule[], q: string): [string, SheetRule[]][] {
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const by = new Map<string, SheetRule[]>();
  for (const r of rules) {
    const text = `${r.category} ${ruleText(r)}`.toLowerCase();
    if (words.every((w) => text.includes(w))) by.set(r.category, [...(by.get(r.category) ?? []), r]);
  }
  return [...by].sort((a, b) => a[0].localeCompare(b[0]));
}

export interface ProjectBudget { budget: number; paid: number; planned: number; left: number; extra: number; next?: { label: string; date: string; amount: number; late: boolean } }

/** A project's money on one bar: its likely estimate (else what is spent plus still planned), what is paid, what is still planned,
 *  what is left (below zero: over), and the next payment. `paid` is what the desk counted against the plan; `extra` is tagged but not
 *  counted (the desk nets counted charges out of the planned lines, so the two never add up twice). Null when it has no plan. */
export function projectBudget(r: ProjectRow): ProjectBudget | null {
  if (!r.plan) return null;
  const paid = r.plan.paid, planned = r.toPay, budget = r.plan.estimate?.likely ?? paid + planned;
  if (budget <= 0 && paid <= 0) return null;
  const extra = Math.max(0, Math.round((r.spent - paid) * 100) / 100);
  const due = r.plan.lines.filter((x) => !x.in && x.remaining > 0).sort((a, b) => a.date.localeCompare(b.date))[0];
  return { budget, paid, planned, extra, left: Math.round((budget - paid - planned) * 100) / 100,
    next: due && { label: due.label, date: due.date, amount: due.remaining, late: due.late } };
}
