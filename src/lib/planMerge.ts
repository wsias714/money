/* A plan edit held on the phone, moved onto a plan that was saved elsewhere meanwhile. Only what the phone changed is carried over, field
   by field (a budget or a rating by its line, a plan by its id), so the other save survives. Pure. */
import type { PlanItem, PlanState } from "./moneyTypes.ts";

/** Spaces and key order do not count: the desk tidies both. */
export const canon = (v: unknown): unknown => (typeof v === "string" ? v.trim().replace(/\s+/g, " ")
  : Array.isArray(v) ? v.map(canon)
  : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, canon(x)])) : v);
export const same = (a: unknown, b: unknown) => JSON.stringify(canon(a)) === JSON.stringify(canon(b));

type Fields = Record<string, unknown>;
const BY_LINE = ["budgets", "now", "ratings", "mix_targets", "income_adj"], OWN = new Set(["version", "updated_at", "plans", "next_id", ...BY_LINE]);
const WORDS: Record<string, string> = { target: "savings target", min_save: "least to save", budgets: "budgets", now: "spending now", ratings: "ratings", later: "ratings", mix_targets: "investment mix", names: "names", income_adj: "income figures", gifts: "gifts" };

/** `from`: the saved plan the edit began on. `theirs`: the saved plan now. `sent`: an edit of ours that may be in it already, so what it
    holds of that is not someone else's. `clash`: what was changed in both places; there the phone's value is used. */
export function mergePlan(from: PlanState, theirs: PlanState, mine: PlanState, sent?: PlanState): { state: PlanState; clash: string[] } {
  const clash = new Set<string>();
  const pick = (name: string, f: unknown, t: unknown, m: unknown, s: unknown): unknown => {
    if (same(t, f) || (sent && same(t, s))) return m;
    if (same(m, f) || same(m, t)) return t;
    clash.add(WORDS[name] ?? (name.startsWith("“") ? name : name.startsWith("tax_") ? "tax options" : "settings"));
    return m;
  };
  const merge = (f: Fields, t: Fields, m: Fields, s: Fields, name: (k: string) => string, skip?: Set<string>): Fields => {
    const out: Fields = {};
    for (const k of new Set([...Object.keys(t), ...Object.keys(m)])) {
      if (skip?.has(k)) continue;
      const v = pick(name(k), f[k], t[k], m[k], s[k]);
      if (v !== undefined) out[k] = v;
    }
    return out;
  };
  const F = from as unknown as Fields, T = theirs as unknown as Fields, M = mine as unknown as Fields, S = (sent ?? {}) as unknown as Fields;
  const obj = (x: Fields, k: string) => (x[k] ?? {}) as Fields;
  const state = { ...merge(F, T, M, S, (k) => k, OWN), version: theirs.version, updated_at: theirs.updated_at } as Fields;
  for (const k of BY_LINE) if (k in T || k in M) state[k] = merge(obj(F, k), obj(T, k), obj(M, k), obj(S, k), () => k);

  const at = (p: PlanState | undefined, id: number) => p?.plans?.find((x) => x.id === id);
  const plans: PlanItem[] = [], extra: PlanItem[] = [];
  for (const id of new Set([...(theirs.plans ?? []), ...(mine.plans ?? [])].map((x) => x.id))) {
    const f = at(from, id), t = at(theirs, id), m = at(mine, id), s = at(sent, id);
    if (!f && !s && t && m && !same(t, m)) { plans.push(t); extra.push(m); continue; }   // both added one and it got the same number
    const v = pick(`“${(m ?? t)!.name}”`, f, t, m, s) as PlanItem | undefined;
    if (v) plans.push(v);
  }
  let next = Math.max(theirs.next_id ?? 1, mine.next_id ?? 1);
  for (const x of extra) plans.push({ ...x, id: next++ });
  if (theirs.plans || mine.plans) { state.plans = plans; state.next_id = next; }
  return { state: state as unknown as PlanState, clash: [...clash] };
}
