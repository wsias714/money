// What is behind one row of the needs / choices split: its payments over the months the split averages.
import type { MoneyFile, SplitRow } from "./moneyTypes.ts";

export function splitDetail(m: MoneyFile, name: string, per: "3m" | "12m", typical: boolean): { months: string[]; rows: SplitRow[]; total: number } {
  const all = m.savings_review?.monthly ?? [];
  const span = per === "3m" ? all.slice(-3) : all, kept = typical ? span.filter((r) => !r.lump) : span;
  const months = (kept.length ? kept : span).map((r) => r.month), want = new Set(months);
  const detail = m.savings_review?.composition?.rows;
  const structured = Boolean(detail?.some((x) => x.s === "Needs" || m.spend?.lines?.some((l) => l.name === x.s)));
  const charges: SplitRow[] = structured
    ? []
    : (m.spend?.charges ?? []).filter((x) => x.b === "Personal" && x.s === name).map((x) => ({ d: x.d, a: x.a, v: x.v, c: x.c ?? "", s: name }));
  const rows = [...charges, ...(detail ?? []).filter((x) => x.s === name)].filter((x) => want.has(x.d.slice(0, 7))).sort((a, b) => b.d.localeCompare(a.d) || b.a - a.a);
  return { months, rows, total: rows.reduce((t, x) => t + x.a, 0) };
}

/** Whether the file splits spending the current way: the choices are exactly the spending lines and everything else is needs. How the needs are
 *  broken down does not matter: the desk may send them as one row or many. */
export function choicesAreSpendingLines(m: MoneyFile): boolean {
  const choices = new Set(m.savings_review?.composition?.disc.map((r) => r.name)), lines = new Set(m.spend.lines.map((l) => l.name));
  return choices.size > 0 && choices.size === lines.size && [...choices].every((n) => lines.has(n));
}
