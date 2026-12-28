/* Where a payment goes: one computation behind Plan > Outlook and Plan > Tax, so both say the same thing. Pure.

   Everything is read off one cash path (cashPath): the desk's forecast, less the plans that count. The desk's forecast already has
   regular pay, usual spending, bills, estimated tax and every bonus and LTIP; it has no project payments, so those are taken off here,
   once, from the live plans. A tax to-do is usually in a plan too (a transfer line, `keep`): then the plan's line is the amount and the
   to-do only names it. A to-do that no plan carries is taken off on its own. */
import type { DeferralRow, MoneyFile, PlanState, ProjectLine, ProjectPlan } from "./moneyTypes.ts";
import { activePlans, isThisMonth, itemMonth, lineIndex, restOfMonth, simulate } from "./moneyEngine.ts";
import { monthYear } from "./moneyFormat.ts";
import { daysLeft } from "./deferrals.ts";

const total = (a: { amount: number }[]) => a.reduce((s, x) => s + x.amount, 0);

// ---- which plan line pays which tax to-do ----
const PLAIN = new Set(["the", "for", "and", "account", "contribution", "top", "last", "day", "year", "next", "backdoor", "roth", "send", "from", "with"]);
/** The words that say what a name is about; a possessive ("Pat's") says whose it is and is not enough on its own. */
function words(s: string): { what: Set<string>; whose: Set<string> } {
  const what = new Set<string>(), whose = new Set<string>();
  for (const w of s.toLowerCase().replace(/’/g, "'").replace(/401\(k\)/g, "k401").match(/[a-z][a-z0-9']*/g) ?? []) {
    if (/'s$/.test(w)) { whose.add(w.slice(0, -2)); continue; }
    const t = w.replace(/'/g, "").replace(/s$/, "");
    if (t.length > 2 && !PLAIN.has(t)) what.add(t);
  }
  return { what, whose };
}
const shared = (a: Set<string>, b: Set<string>) => [...a].filter((x) => b.has(x)).length;

/** A to-do no plan carries, ticked as sent this many days before the newest bank row, is taken as already out of the cash figure. */
const SETTLED_DAYS = 5;
export const lineKey = (p: ProjectPlan, x: ProjectLine) => `${p.id}#${p.lines.indexOf(x)}`;
/** Each tax to-do that moves money, matched to the plan line that carries it (a transfer to an own account), or left loose.
    Plans that are ideas or finished count for matching: switching a plan off must not bring its to-do back as a second charge. */
export function matchSteps(m: MoneyFile): { byLine: Map<string, DeferralRow[]>; loose: DeferralRow[]; gone: DeferralRow[] } {
  const lines = (m.project_plans ?? []).flatMap((p) => p.lines.filter((x) => x.keep && !x.in).map((x) => ({ key: lineKey(p, x), ...words(`${p.name} ${x.label}`) })));
  const byLine = new Map<string, DeferralRow[]>(), loose: DeferralRow[] = [], gone: DeferralRow[] = [];
  for (const r of m.tax?.priorities?.rows ?? []) {
    if (r.state === "done" || r.state === "optional" || !(r.move && r.move > 0)) continue;
    const w = words(r.account);
    let best: { key: string; score: number } | null = null;
    for (const l of lines) {
      const what = shared(w.what, l.what);
      if (!what) continue;
      const score = 4 * shared(w.whose, l.whose) + 2 * what - (byLine.has(l.key) ? 1 : 0);
      if (!best || score > best.score) best = { key: l.key, score };
    }
    if (best) byLine.set(best.key, [...(byLine.get(best.key) ?? []), r]); else if (r.sent && daysLeft(m.data_through, r.sent) >= SETTLED_DAYS) gone.push(r); else loose.push(r);
  }
  return { byLine, loose, gone };
}

// ---- the cash path ----
/** A month end: `cash` is everything (checking and what has been invested since today), split into the two. `moved` is that month's move to the brokerage.
    `free` is the most that could leave by then without this or a later month falling under the floor. */
export interface PathRow { month: string; cash: number; checking: number; invested: number; moved: number; free: number }

/** Month ends from the month in progress on. Money is invested only when no later month needs it: what stays under the ceiling, and
    anything above it that a coming bill will use, stays in checking. `projects`: another set of plans than the active ones, to see cash with or without one. */
export function cashPath(m: MoneyFile, plan: PlanState, projects: ProjectPlan[] = activePlans(m)): PathRow[] {
  const cur = restOfMonth(m), loose = total(matchSteps(m).loose.map((r) => ({ amount: r.move ?? 0 })));
  const mine = total((plan.plans ?? []).filter((x) => x.on && isThisMonth(m, x)).map((x) => ({ amount: x.amt })));
  const due = total(projects.flatMap((p) => p.lines.filter((x) => !x.in && x.remaining > 0 && lineIndex(m, x) === -1).map((x) => ({ amount: x.remaining }))));
  const ends = [{ month: cur.month, cash: m.cash_now + cur.income - cur.spend - mine - due - loose },
    ...simulate(m, plan, projects).map((r) => ({ month: r.month, cash: r.cash - loose }))];
  const invested = ends.map(() => 0), free = ends.map(() => 0);
  let low = Infinity;
  for (let i = ends.length - 1; i >= 0; i--) { low = Math.min(low, ends[i].cash); invested[i] = Math.max(0, low - m.ceiling); free[i] = Math.max(0, low - m.floor); }
  return ends.map((r, i) => ({ ...r, invested: invested[i], checking: r.cash - invested[i], moved: invested[i] - (invested[i - 1] ?? 0), free: free[i] }));
}
/** The lowest month end, the first of equals. */
export const lowest = (rows: PathRow[]): PathRow => rows.reduce((a, b) => (b.cash < a.cash - 0.005 ? b : a));

// ---- the arrivals ----
export interface ArrivalPick { key: string; at: number; kind: string; label: string; net: number }   // at: index into the cash path (0 = the month in progress)
/** This month's money first (always there, so a bonus that has just landed can still be planned), then each bonus and LTIP in the forecast. */
export function arrivalPicks(m: MoneyFile): ArrivalPick[] {
  const cur = restOfMonth(m), all = m.income?.arrivals ?? [];
  const same = all.find((a) => a.month.slice(5, 7) === cur.month.slice(5, 7))?.kind, kind = cur.lump <= 0 ? "" : same && same !== "Other" ? same : "extra pay";   // the same month a year on says what it is
  const out: ArrivalPick[] = [{ key: "now", at: 0, kind, label: kind ? `${monthYear(cur.month)} ${kind}` : "Money you have now", net: Math.max(0, cur.lump) }];
  (m.forecast?.months ?? []).slice(0, 24).forEach((r, i) => {
    const here = all.filter((a) => a.month === r.month);
    if (here.length) out.push({ key: r.month, at: i + 1, kind: here.map((a) => a.kind).join(" and "), label: `${monthYear(r.month)} ${here.map((a) => a.kind).join(" and ")}`, net: here.reduce((s, a) => s + a.net, 0) });
  });
  return out;
}

export interface GoItem { key: string; kind: "plan" | "mine" | "account"; label: string; amount: number; at: number; month: string;
  steps: DeferralRow[];                              // the tax to-dos this pays
  parts: { label: string; month: string; amount: number }[] }
export interface WhereItGoes {
  pick: ArrivalPick; until: string;                  // until: the last month before the next payment arrives
  start: number; regular: number;                    // cash when it lands, and regular pay less usual spending from then to the low point
  items: GoItem[]; later: GoItem[];                  // due by the low point; due after it (regular pay covers those)
  paid: GoItem[];                                    // tax to-dos the plan already shows as paid: out of cash, so not taken off again
  low: { month: string; cash: number };              // what is left at the low point, everything due by then paid
  keep: number; held: number; heldFor: string;       // stays in checking; held back for a lower month after the next payment
  safe: number; short: number;                       // to invest; how far the low point falls under the floor
  expected: number }                                 // project money in that may come; never counted

export function whereItGoes(m: MoneyFile, plan: PlanState, key = "now"): WhereItGoes {
  const picks = arrivalPicks(m), n = Math.max(0, picks.findIndex((p) => p.key === key)), pick = picks[n];
  const path = cashPath(m, plan), end = picks[n + 1]?.at ?? path.length;
  const window = path.slice(pick.at, end), lowRow = lowest(window), lowAt = pick.at + window.indexOf(lowRow);
  const before = pick.at > 0 ? path[pick.at - 1] : null;
  const month = (at: number) => path[at]?.month ?? "";
  const { byLine, loose, gone } = matchSteps(m);
  const all: GoItem[] = [], paid: GoItem[] = [];
  let expected = 0;
  for (const p of activePlans(m)) for (const x of p.lines) {
    const i = lineIndex(m, x), at = i == null ? null : i + 1, steps = byLine.get(lineKey(p, x)) ?? [];
    const item = (amount: number): GoItem => ({ key: lineKey(p, x), kind: x.keep ? "account" : "plan", label: steps.length ? steps.map((r) => r.account).join(" and ") : x.keep ? x.label : p.name,
      amount, at: at ?? 0, month: month(at ?? 0), steps, parts: x.keep ? [] : [{ label: x.label, month: month(at ?? 0), amount }] });
    if (!x.in && x.remaining <= 0 && steps.length && pick.at === 0) paid.push(item(x.paid ?? x.amount));
    if (at == null || at < pick.at || at >= end || x.remaining <= 0) continue;
    if (x.in) expected += x.remaining; else all.push(item(x.remaining));
  }
  for (const x of plan.plans ?? []) {
    const at = isThisMonth(m, x) ? 0 : path.findIndex((r, i) => i > 0 && r.month === itemMonth(m, x));
    if (x.on && x.amt > 0 && at >= pick.at && at < end) all.push({ key: `mine-${x.id}`, kind: "mine", label: x.name, amount: x.amt, at, month: month(at), steps: [], parts: [] });
  }
  const alone = (r: DeferralRow): GoItem => ({ key: `step-${r.id}`, kind: "account", label: r.account, amount: r.move ?? 0, at: 0, month: month(0), steps: [r], parts: [] });
  if (pick.at === 0) { all.push(...loose.map(alone)); paid.push(...gone.map(alone)); }
  const due = all.filter((x) => x.at <= lowAt);
  const start = before ? before.checking : m.cash_now, left = lowRow.cash - (before?.invested ?? 0);
  const safe = path[pick.at].moved, keep = Math.min(left, m.ceiling), after = path.slice(pick.at);
  return { pick, until: month(end - 1), start, regular: left - start - pick.net + total(due), items: merge(due), later: merge(all.filter((x) => x.at > lowAt)), paid,
    low: { month: lowRow.month, cash: left }, keep, held: Math.max(0, left - keep - safe), heldFor: lowest(after).month, safe, short: Math.max(0, m.floor - left), expected };
}

/** One row per project (its payments inside), accounts and own plans one each; plans first, then accounts, each by date. */
function merge(items: GoItem[]): GoItem[] {
  const out: GoItem[] = [];
  for (const x of [...items].sort((a, b) => a.at - b.at)) {
    const same = x.kind === "plan" ? out.find((o) => o.kind === "plan" && o.key === x.key.split("#")[0]) : undefined;
    if (same) { same.amount += x.amount; same.parts.push(...x.parts); }
    else out.push(x.kind === "plan" ? { ...x, key: x.key.split("#")[0], parts: [...x.parts] } : x);
  }
  return [...out.filter((x) => x.kind !== "account"), ...out.filter((x) => x.kind === "account")];
}
