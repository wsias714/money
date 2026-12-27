import { useState } from "react";
import type { Payload } from "./lib/inbox.ts";
import { moneyTaxDoc } from "./lib/inbox.ts";
import type { TaxDocs } from "./lib/moneyTypes.ts";
import { shrinkPhoto } from "./lib/photo.ts";
import { Why } from "./Fold.tsx";

export type DocSender = (p: Payload, file: Blob) => Promise<string>;

const STATUS = { received: ["ok", "Received"], waiting: ["", "Not yet"], missing: ["warn", "Missing"] } as const;

/** The year's tax documents: what is already in the Dropbox tax folder (the desk reads it, so a file dropped in by hand counts) and a way to
    add one from the phone. A PDF goes as it is, a photo is shrunk to a readable JPEG; Bench files it into the same folder. */
export function MoneyTaxDocs({ docs, send, can }: { docs: TaxDocs; send: DocSender; can: boolean }) {
  const [yi, setYi] = useState(0);
  const [pick, setPick] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const y = docs.years[Math.min(yi, docs.years.length - 1)];
  if (!y) return null;

  const choose = async (f: File | null | undefined) => {
    if (!f || !pick) return;
    setBusy(true); setMsg(null);
    try {
      const isPdf = f.type === "application/pdf" || /\.pdf$/i.test(f.name);
      const blob = isPdf ? f : await shrinkPhoto(f, 2400, 0.85);
      if (blob.size > docs.max_mb * 1_000_000) { setMsg({ ok: false, text: `That file is over ${docs.max_mb} MB.` }); return; }
      const name = (f.name || "document").replace(/\.[A-Za-z0-9]{2,4}$/, "");
      const err = await send(moneyTaxDoc({ year: y.year, doc: pick, name, ext: isPdf ? "pdf" : "jpg" }), blob);
      if (err) { setMsg({ ok: false, text: err }); return; }
      setMsg({ ok: true, text: `Sent. The desk files it in ${y.folder} within about 15 minutes and the list updates.` });
      setPick(null);
    } catch {
      setMsg({ ok: false, text: `Could not read ${f.name || "that file"} as a PDF or a photo.` });
    } finally { setBusy(false); }
  };

  return <>
    <h2>Tax documents<small>{y.folder}</small></h2>
    {docs.years.length > 1 && <div className="mo-seg" role="group" aria-label="Tax year">
      {docs.years.map((x, i) => <button key={x.year} aria-pressed={i === yi} onClick={() => { setYi(i); setPick(null); setMsg(null); }}>{x.year}</button>)}
    </div>}
    <div className="card flush">
      {y.docs.map((d) => {
        const [tone, word] = STATUS[d.status];
        return <button key={d.key} className="mo-row nt-doc" aria-pressed={pick === d.key} disabled={!can} onClick={() => setPick(pick === d.key ? null : d.key)}>
          <span><span className="t">{d.label}</span><span className="meta nt-sub">{d.form}{d.files.length ? ` · ${d.files.length} file${d.files.length === 1 ? "" : "s"}` : ""}</span></span>
          <span className={`chip ${tone}`}>{word}</span>
        </button>;
      })}
    </div>
    {pick && <div className="card nt">
      <p className="meta">Add to: {y.docs.find((d) => d.key === pick)?.label ?? docs.choices.find((c) => c.key === pick)?.label ?? "this folder"}. A PDF or a photo, up to {docs.max_mb} MB.</p>
      <label className="btn p">{busy ? "Sending…" : "Choose a PDF or photo"}
        <input type="file" accept="application/pdf,image/*" hidden disabled={busy} onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = ""; }} /></label>
    </div>}
    {!pick && <div className="nt-more">
      <label className="field">Something that is not on the list
        <select className="ans" value="" disabled={!can} onChange={(e) => { if (e.target.value) setPick(e.target.value); }}>
          <option value="">Add another document…</option>
          {docs.choices.filter((c) => !y.docs.some((d) => d.key === c.key)).map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
        </select></label>
    </div>}
    <Why>The desk reads this folder. A file you drop into {y.folder} in Dropbox shows here after the next refresh, and an upload from here lands in the same folder.
      {y.other.length > 0 ? ` Also in the folder: ${y.other.length} other file${y.other.length === 1 ? "" : "s"}.` : ""}{!y.exists ? " The folder is created with the first upload." : ""}</Why>
    {msg && <div className={`meta ${msg.ok ? "ok" : "err"}`} role="status">{msg.text}</div>}
    {!can && <div className="meta">Connect Dropbox in Settings to add documents.</div>}
  </>;
}
