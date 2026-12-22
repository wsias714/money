/* What an AWT (rental) charge is. The ledger's own category for one is usually just the property's name, so until Wade picks a category the
   Activity list shows the line the desk's rental books file it under. The picker offers those same lines, which are the filed Schedule E's. */
import type { Money } from "./snapshot.ts";
import type { MoneyFile } from "./moneyTypes.ts";

/** Headings in the desk's category tree, not something a charge can be. */
const HEADINGS = new Set(["AWT Property", "AWT Income"]);
/** The books show the interest part of the payment and the spread tax; as a category they are the payment and the bill. */
const PICKED: Record<string, string> = { "Mortgage interest": "Mortgage", "Property tax": "Property Tax" };
const INCOME = new Set(["Rents", "Other income"]);

/** Activity data with the rental's rows named by their books line, and only real lines in the picker. */
export function withAwtCategories(data: Money, file: MoneyFile | null | undefined): Money {
  const lines = data.choices?.AWT;
  if (!lines) return data;
  const offered = lines.filter((c) => !HEADINGS.has(c));
  if (!offered.length) return data;
  const at = new Map<string, Set<string>>();
  for (const y of file?.rental_books?.years ?? []) for (const [name, c] of Object.entries(y.categories)) for (const r of c.rows) {
    const key = `${r.d}|${(INCOME.has(name) ? r.a : -r.a).toFixed(2)}`;
    at.set(key, (at.get(key) ?? new Set()).add(PICKED[name] ?? name));
  }
  const nameOf = (date: string, amount: number | null, category: string) => {
    if (offered.includes(category) || amount == null) return category;       // picked by hand: the ledger says it
    const found = at.get(`${date}|${amount.toFixed(2)}`);
    return found?.size === 1 && offered.includes([...found][0]) ? [...found][0] : category;
  };
  return { ...data, choices: { ...data.choices, AWT: offered },
    recent: data.recent?.map((r) => (r.bucket === "AWT" ? { ...r, category: nameOf(r.date, r.amount, r.category) } : r)),
    today: data.today?.map((r) => {
      if (r.bucket !== "AWT") return r;
      const name = nameOf(r.date, r.amount, r.category ?? "");
      return offered.includes(name) ? { ...r, category: name, sub_category: name } : r;
    }) };
}
