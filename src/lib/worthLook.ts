/* Investments > "Worth a look": the desk's warnings and the mix as at most three plain sentences, one action each. */
export interface Look { id: string; text: string; action: string; open: string }   // open: a page of the Assets drill, or "#anchor" on this screen

export interface LookInput {
  checks: { level: string; kind: string; text: string }[];
  idle: { n: number; total: number };
  holdings: { key: string; name: string; value: number }[];
  total: number;
  flags: { id: string; text: string }[];          // the mix against its targets
  old: number[];                                   // indexes of accounts not updated lately
  money: (n: number) => string;
}

const many = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const BARE = /no itemized positions/;

export function worthLook(x: LookInput, dismissed: string[] = []): Look[] {
  const warns = x.checks.filter((c) => c.level === "warn"), of = (k: string) => warns.filter((c) => c.kind === k);
  const out: Look[] = [];
  if (of("cash").length && x.idle.n) out.push({ id: `cash:${x.idle.n}`, text: `${x.money(x.idle.total)} is sitting in cash in ${many(x.idle.n, "investment account")}.`, action: "See where", open: "idle" });
  for (const c of of("concentration")) {
    const h = x.holdings.find((y) => c.text.startsWith(y.name));
    if (h && x.total > 0) out.push({ id: `conc:${h.key}`, text: `${h.name} is ${Math.round((h.value / x.total) * 100)}% of everything invested.`, action: "See it", open: `fund:${h.key}` });
    else out.push({ id: `conc:${c.text.slice(0, 40)}`, text: c.text, action: "Read more", open: "#notes" });
  }
  const mix = x.flags.find((f) => f.id.startsWith("mix:"));
  if (mix) out.push({ id: mix.id, text: `${mix.text}.`, action: "See the mix", open: "#mix" });
  if (x.old.length) out.push({ id: `old:${x.old.length}`, text: `${many(x.old.length, "account")} ${x.old.length === 1 ? "has" : "have"} not been updated in over 45 days.`, action: "See which", open: `acct:${x.old[0]}` });
  const bare = of("data").filter((c) => BARE.test(c.text)).length;
  if (bare) out.push({ id: `bare:${bare}`, text: `${many(bare, "account")} ${bare === 1 ? "shows" : "show"} a balance but not what is in it.`, action: "Read more", open: "#notes" });
  for (const c of warns) if (!["cash", "concentration"].includes(c.kind) && !BARE.test(c.text)) out.push({ id: `${c.kind}:${c.text.slice(0, 40)}`, text: c.text, action: "Read more", open: "#notes" });
  return out.filter((l) => !dismissed.includes(l.id)).slice(0, 3);
}
