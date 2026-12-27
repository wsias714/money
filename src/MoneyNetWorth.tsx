/* Type a home's new value, read on Zillow or Redfin. (The Net worth view this file held is Assets > Projection since 12-25.) */
import { useState } from "react";
import type { BalanceLine } from "./lib/moneyTypes.ts";
import type { Sender } from "./Answer.tsx";
import { moneyHome } from "./lib/inbox.ts";

/** Read a home's value on Zillow or Redfin (the links open the home's own page), type it here: the desk dates it today and every figure follows. */
export function HomeValue({ l, send, can }: { l: BalanceLine; send?: Sender; can: boolean }) {
  const [v, setV] = useState("");
  const [src, setSrc] = useState<"Zillow" | "Redfin">((l.links?.[0]?.name === "Redfin" ? "Redfin" : "Zillow"));
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const n = Number(v.replace(/[$,\s]/g, ""));
  const ok = Number.isFinite(n) && n >= 10000 && n <= 100000000;
  return <div className="hs-link">
    <div className="meta">Update the value of {l.line}</div>
    <div className="row">{(l.links ?? []).map((k) => <a key={k.name} className="btn" href={k.url} target="_blank" rel="noopener noreferrer">Open {k.name} ↗</a>)}</div>
    {send && <>
      <div className="row mo-newgroup"><input className="ans" inputMode="numeric" value={v} onChange={(e) => setV(e.target.value)} placeholder="Value you read, e.g. 1,480,000" aria-label={`New value for ${l.line}`} />
        <select className="ans nw-src" value={src} onChange={(e) => setSrc(e.target.value as "Zillow" | "Redfin")} aria-label="Where you read it"><option>Zillow</option><option>Redfin</option></select></div>
      <div className="row"><button className="primary" disabled={!can || !ok || !l.home} onClick={async () => { const m = await send(moneyHome(l.home!, n, src)); if (m) { setMsg({ ok: false, text: m }); return; } setMsg({ ok: true, text: "Saved. The desk applies it within 15 minutes of getting it, and every figure follows." }); setV(""); }}>Save value</button></div>
    </>}
    {msg && <div className={`meta ${msg.ok ? "ok" : "err"}`} role="status">{msg.text}</div>}
  </div>;
}
