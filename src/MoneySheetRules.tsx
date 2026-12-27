/* The Tiller sheet's AutoCat rules on the Rules tab: searchable, folded by category, read only. */
import { useState } from "react";
import { ruleGroups, ruleText } from "./lib/moneyProjects.ts";
import type { SheetRule } from "./lib/moneyTypes.ts";
import { Why } from "./Fold.tsx";

export default function MoneySheetRules({ rules, held }: { rules?: SheetRule[]; held: number }) {
  const [q, setQ] = useState("");
  if (!rules) return null;
  const groups = ruleGroups(rules, q);
  return <>
    <h2>From your Tiller sheet<small>{rules.length} rules</small></h2>
    <Why>The sheet's AutoCat tab, where the first rule that matches wins. Change them there; they update here with the daily sync.{held > 0 ? ` ${held} NCPT rules stay on the desk.` : ""}</Why>
    <input className="search" type="search" placeholder="Search merchant, category or account" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search sheet rules" />
    {groups.length === 0 ? <div className="empty">No rule matches.</div> : <div className="card flush">{groups.map(([category, list]) => <details className="more pr-row" key={category} open={q.trim() !== ""}>
      <summary><span className="t">{category}</span><span className="meta">{list.length}</span></summary>
      {list.map((r, i) => <div className="mo-row" key={i}>{ruleText(r)}</div>)}
    </details>)}</div>}
  </>;
}
