/** At most three things, one action each. "Not now" stays put until the matter itself changes. */
import { useState } from "react";
import type { Look } from "./lib/worthLook.ts";
import { DISMISSED_LOOKS } from "./lib/money.ts";

const read = (): string[] => { try { const v: unknown = JSON.parse(localStorage.getItem(DISMISSED_LOOKS) ?? "[]"); return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []; } catch { return []; } };

export function WorthLook({ looks, open }: { looks: (gone: string[]) => Look[]; open: (where: string) => void }) {
  const [gone, setGone] = useState(read);
  const list = looks(gone);
  if (!list.length) return null;
  const dismiss = (id: string) => {
    const next = [...gone, id].slice(-60);
    setGone(next);
    try { localStorage.setItem(DISMISSED_LOOKS, JSON.stringify(next)); } catch { /* ignore */ }
  };
  const go = (where: string) => {
    if (!where.startsWith("#")) return open(where);
    const el = document.getElementById(where.slice(1));
    if (el instanceof HTMLDetailsElement) el.open = true;
    el?.scrollIntoView({ block: "start", behavior: "smooth" });
  };
  return <>
    <h2>Worth a look</h2>
    <div className="card flush">{list.map((l) => <div className="mo-step mo-look" key={l.id}>
      <div>{l.text}</div>
      <div className="row"><button onClick={() => go(l.open)}>{l.action} ›</button><button className="lnk" onClick={() => dismiss(l.id)}>Not now</button></div>
    </div>)}</div>
  </>;
}
