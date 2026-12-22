import { noteProblem, noteYears, notesCsv } from "./lib/notesCsv.ts";
import { useState } from "react";
import type { Payload, NoteKind } from "./lib/inbox.ts";
import { moneyNote } from "./lib/inbox.ts";
import type { MoneyFile } from "./lib/moneyTypes.ts";
import { fmtFull, localDay, shortDate } from "./lib/moneyFormat.ts";
import { shrinkPhoto } from "./lib/photo.ts";
import { MoneyTaxDocs } from "./MoneyTaxDocs.tsx";
import type { DocSender } from "./MoneyTaxDocs.tsx";

export type NoteSender = (p: Payload, photos: Blob[]) => Promise<string>;

const KINDS: [NoteKind, string][] = [["donation", "Donation"], ["mileage", "Mileage"], ["receipt", "Receipt"], ["note", "Note"]];
const KIND_WORD: Record<string, string> = { donation: "Donation", mileage: "Mileage", receipt: "Receipt", note: "Note" };
const num = (s: string) => { const v = Number(s.replace(/[$,\s]/g, "")); return s.trim() !== "" && Number.isFinite(v) && v >= 0 ? v : null; };

const HINT: Record<NoteKind, string> = {
  donation: "Photo of the receipt, and what the items are worth (Goodwill's valuation guide helps). A noncash gift over $500 needs a form at tax time.",
  mileage: "Miles driven, and where and why. For an AWT trip: the rental address and the job.",
  receipt: "Photo of the receipt and the amount. For AWT, say which unit and what it was for.",
  note: "Anything worth keeping with a date: a photo, a few words.",
};

/** Add a note with photos, and the recent ones the desk has filed. */
const download = (text: string, name: string) => {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export function MoneyNotes({ file, send, sendDoc, can }: { file?: MoneyFile; send: NoteSender; sendDoc: DocSender; can: boolean }) {
  const [kind, setKind] = useState<NoteKind>("donation");
  const [bucket, setBucket] = useState<"Personal" | "AWT">("Personal");
  const [date, setDate] = useState(() => localDay());
  const [text, setText] = useState("");
  const [amount, setAmount] = useState("");
  const [miles, setMiles] = useState("");
  const [photos, setPhotos] = useState<{ name: string; blob: Blob }[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const addPhotos = async (list: FileList | null) => {
    if (!list) return;
    setMsg(null);
    const next = [...photos];
    for (const f of Array.from(list)) {
      if (next.length >= 4) { setMsg({ ok: false, text: "Four photos at most per note." }); break; }
      try { next.push({ name: f.name || `photo ${next.length + 1}`, blob: await shrinkPhoto(f) }); }
      catch { setMsg({ ok: false, text: `Could not read ${f.name || "that file"} as a photo.` }); }
    }
    setPhotos(next);
  };

  const a = kind === "mileage" ? null : num(amount), m = kind === "mileage" ? num(miles) : null;
  const empty = !text.trim() && !(kind === "mileage" ? miles : amount).trim() && photos.length === 0;
  const submit = async () => {
    const bad = noteProblem(date, kind === "mileage" ? { miles } : { amount }, kind === "mileage" ? m : a);
    if (bad) { setMsg({ ok: false, text: bad }); return; }
    setBusy(true); setMsg(null);
    const p = moneyNote({ nkind: kind, bucket, date, text, amount: a, miles: m, photos: photos.length });
    const err = await send(p, photos.map((x) => x.blob));
    setBusy(false);
    if (err) { setMsg({ ok: false, text: err }); return; }
    setMsg({ ok: true, text: "Saved. The desk files it within 15 minutes and it shows below." });
    setText(""); setAmount(""); setMiles(""); setPhotos([]);
  };

  const items = file?.notes?.items ?? [], yr = file?.notes?.year;
  return <>
    <div className="card nt">
      <div className="mo-seg" role="group" aria-label="What kind of note">
        {KINDS.map(([k, label]) => <button key={k} aria-pressed={kind === k} onClick={() => setKind(k)}>{label}</button>)}
      </div>
      <p className="meta nt-hint">{HINT[kind]}</p>
      <div className="mo-seg" role="group" aria-label="Personal or AWT">
        {(["Personal", "AWT"] as const).map((b) => <button key={b} aria-pressed={bucket === b} onClick={() => setBucket(b)}>{b}</button>)}
      </div>
      <label className="field">Date<input className="ans" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
      <label className="field">{kind === "mileage" ? "Where and why" : "What it is"}
        <textarea className="ans" rows={3} maxLength={500} value={text} onChange={(e) => setText(e.target.value)}
          placeholder={kind === "mileage" ? "e.g. Service call at the rental, replaced the faucet" : kind === "donation" ? "e.g. Goodwill: clothing, housewares, kids' toys" : ""} /></label>
      {kind === "mileage"
        ? <label className="field">Miles<input className="ans" inputMode="decimal" value={miles} onChange={(e) => setMiles(e.target.value)} placeholder="round trip" /></label>
        : <label className="field">{kind === "donation" ? "Estimated value ($)" : "Amount ($)"}<input className="ans" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="optional" /></label>}
      <div className="nt-photos">
        <label className="btn">Add photos<input type="file" accept="image/*" multiple hidden onChange={(e) => { void addPhotos(e.target.files); e.target.value = ""; }} /></label>
        {photos.map((x, i) => <button key={`${x.name}-${i}`} className="chip" onClick={() => setPhotos(photos.filter((_, j) => j !== i))} aria-label={`Remove ${x.name}`}>
          {Math.round(x.blob.size / 1024)} KB ×</button>)}
      </div>
      <button className="btn p nt-save" disabled={!can || busy || empty} onClick={() => void submit()}>{busy ? "Sending…" : "Save note"}</button>
      {!can && <div className="meta">Connect Dropbox in Settings to send notes.</div>}
      {msg && <div className={`meta ${msg.ok ? "ok" : "err"}`} role="status">{msg.text}</div>}
    </div>

    {yr && yr.count > 0 && <>
      <h2>{file?.year.label ? `${file.year.label} so far` : "Year-end pack"}<small>for the preparer and the AWT books</small></h2>
      <div className="card flush">
        <div className="mo-row"><span className="t">Donations</span><span className="mo-num">{fmtFull(yr.donations)}</span></div>
        {(yr.miles_awt > 0 || yr.miles_personal > 0) && <div className="mo-row"><span><span className="t">AWT miles</span>{yr.mileage_rate != null && <span className="meta"> · IRS rate for each trip's date, now {(yr.mileage_rate * 100).toFixed(1)}¢{yr.rate_confirmed ? "" : ", a rate still to confirm"}</span>}</span>
          <span className="mo-num">{Math.round(yr.miles_awt).toLocaleString("en-US")} mi{yr.mileage_deduction_awt != null ? ` · ${fmtFull(yr.mileage_deduction_awt)}` : ""}</span></div>}
        {yr.miles_personal > 0 && <div className="mo-row"><span className="t">Personal miles</span><span className="mo-num">{Math.round(yr.miles_personal).toLocaleString("en-US")} mi</span></div>}
        {(yr.receipts_awt > 0) && <div className="mo-row"><span className="t">AWT receipts</span><span className="mo-num">{fmtFull(yr.receipts_awt)}</span></div>}
        {(yr.receipts_personal > 0) && <div className="mo-row"><span className="t">Personal receipts</span><span className="mo-num">{fmtFull(yr.receipts_personal)}</span></div>}
      </div>
    </>}
    {noteYears(items).map((y) => <button key={y} className="btn" onClick={() => download(notesCsv(items, y), `money-notes-${y}.csv`)}>Download {y} notes (CSV)</button>)}

    {file?.tax_docs && <MoneyTaxDocs docs={file.tax_docs} send={sendDoc} can={can} />}

    <h2>Filed notes</h2>
    {items.length ? <div className="card flush">{items.map((n) => <div className="mo-ins" key={n.id}>
      <span className="split"><span><span className="chip">{KIND_WORD[n.nkind] ?? n.nkind}</span> <span className="meta">{n.bucket} · {shortDate(n.date)}</span></span>
        <span className="mo-num">{n.amount != null ? fmtFull(n.amount) : n.miles != null ? `${n.miles} mi` : ""}</span></span>
      {n.text && <span className="tx">{n.text}</span>}
      {n.photos > 0 && <span className="meta">{n.photos} photo{n.photos === 1 ? "" : "s"} in Dropbox, Receipts and Notes</span>}
    </div>)}</div> : <div className="empty">Nothing filed yet.</div>}
  </>;
}
