import type { Go } from "./Chrome.tsx";
import { useEffect, useState } from "react";
import type { Money } from "./lib/snapshot.ts";
import type { Sender } from "./Answer.tsx";
import { merchantKey, moneyGroup, moneyGroupDelete, moneyGroupRename, moneyLink, moneyOk, moneyRecat, moneyTxnNote, moneyUndo, moneyUnrule, selectedLinkTarget } from "./lib/inbox.ts";
import type { Bill } from "./lib/moneyTypes.ts";
import { fmtK, shortDate } from "./lib/moneyFormat.ts";
import { filterCharges, isFiltered, NO_FILTER, totals, type Flow } from "./lib/chargeSearch.ts";
import { reviewCategory, reviewItems, reviewKey, reviewWhy } from "./lib/review.ts";
import { BillMark } from "./MoneyBill.tsx";
import { forgetRecat, rememberRecat, usePendingRecat } from "./usePendingRecat.ts";
import type { MoneyFile } from "./lib/moneyTypes.ts";
import { MoneyNotes } from "./MoneyNotes.tsx";
import type { NoteSender } from "./MoneyNotes.tsx";
import type { DocSender } from "./MoneyTaxDocs.tsx";

const money = (n: number | null) => n == null ? "–" : new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n);

export type ChargeRow = { id: string; date: string; merchant: string; amount: number | null; bucket: string; category: string };

/** Everything you can do to one charge: recategorize (and make a merchant rule), put it in a group, leave a note. Works on any charge with an id, whatever its age. */
export function ChargeEditor({ row: fileRow, data, send, can, normalMerchants = [], onMarkNormal, onSaved }: { row: ChargeRow; data: Money; send: Sender; can: boolean; normalMerchants?: string[]; onMarkNormal?: (key: string) => Promise<void>; onSaved?: () => void }) {
  // a change sent from this phone shows at once; the file only follows after the desk applies it
  const shown = usePendingRecat(fileRow.id, fileRow.bucket, fileRow.category);
  const row: ChargeRow = { ...fileRow, bucket: shown.bucket, category: shown.category };
  const choices = data.choices;
  const startBucket = choices && row.bucket in choices ? row.bucket : Object.keys(choices ?? {})[0] ?? row.bucket;
  const inList = (b: string, c: string) => (choices?.[b] ?? []).includes(c);
  const [bucket, setBucket] = useState(startBucket);
  // start on the row's own category only when the picker offers it, so what is shown is what gets sent
  const [category, setCategory] = useState(inList(startBucket, row.category) ? row.category : choices?.[startBucket]?.[0] ?? "");
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState("");
  const canEdit = choices != null;
  const categories = choices?.[bucket] ?? [];
  const unchanged = bucket === row.bucket && category === row.category;
  const edited = shown.pending || (data.edits?.some((e) => e.id === row.id && e.ok && !e.undo) ?? false);
  const flaggedMerchant = (data.today ?? []).some((t) => merchantKey(t.merchant) === merchantKey(row.merchant))
    && !normalMerchants.includes(merchantKey(row.merchant)) && !(data.normal_merchants ?? []).includes(merchantKey(row.merchant));
  const go = async (p: Parameters<Sender>[0]) => {
    const message = await send(p);
    setErr(message);
    setSent(!message);
    const marksNormal = p.kind === "money_recat" ? !("undo" in p && p.undo)
      : p.kind === "money_bill" ? p.cadence !== ""
      : p.kind === "money_link" && !("undo" in p && p.undo) && ("target" in p || "label" in p || "note" in p);
    if (!message && flaggedMerchant && marksNormal) await (onMarkNormal ? onMarkNormal(merchantKey(row.merchant)) : send(moneyOk(merchantKey(row.merchant))));
    if (!message && p.kind === "money_recat") {
      if ("undo" in p && p.undo) forgetRecat(fileRow.id);
      else { rememberRecat(fileRow.id, [fileRow.bucket, fileRow.category], [p.bucket, p.category]); onSaved?.(); }
    }
    return message;
  };
  const lk = data.links, targets = lk?.targets ?? [], linkedTo = lk?.linked?.[row.id], suggestedFor = lk?.suggested?.[row.id];
  const [pendingTarget, setPendingTarget] = useState<string | null>(null);
  useEffect(() => { if (pendingTarget === linkedTo) setPendingTarget(null); }, [linkedTo, pendingTarget]);
  const [rule, setRule] = useState(false);
  const key = merchantKey(row.merchant);
  const sameMerchant = key.length >= 5 ? (data.recent ?? []).filter((r) => r.id !== row.id && merchantKey(r.merchant) === key).length : 0;
  const submit = () => go(moneyRecat(row.id, bucket, category, rule && key.length >= 5));
  const link = (target: string, undo = false) => go(moneyLink(row.id, target, undo));
  const savedNote = lk?.notes?.[row.id] ?? "";
  const [note, setNote] = useState(savedNote);
  const [touched, setTouched] = useState(false);
  useEffect(() => { if (!touched) setNote(savedNote); }, [savedNote, touched]);   // a note that arrives after the row opened fills the box unless Wade is already typing
  const [group, setGroup] = useState("");
  const saveNote = () => go(moneyTxnNote(row.id, note));
  const makeGroup = () => go(moneyGroup(row.id, group));
  const undo = () => go(moneyUndo(row.id));
  return <div className="hs-rec-body">
      {canEdit ? <>
        <label className="field">Bucket<select className="ans" value={bucket} onChange={(e) => { setBucket(e.target.value); setCategory(choices?.[e.target.value]?.[0] ?? ""); }}>
          {Object.keys(choices ?? {}).map((key) => <option key={key} value={key}>{key}</option>)}
        </select></label>
        <label className="field">Category<select className="ans" value={category} onChange={(e) => setCategory(e.target.value)}>
          {categories.map((item) => <option key={item} value={item}>{item}</option>)}
        </select></label>
        {key.length >= 5 && <label className="check"><input type="checkbox" checked={rule} onChange={(e) => setRule(e.target.checked)} />
          <span>Also use this for this merchant's other and future charges<span className="meta block">{sameMerchant} other in the last 30 days; the desk also fixes older ones</span></span></label>}
        <div className="row"><button className="primary" disabled={!can || !category || unchanged || !inList(bucket, category)} onClick={() => void submit()}>Send</button>
          {edited && <button disabled={!can} onClick={() => void undo()}>Undo my edit</button>}</div>
      </> : <div className="meta">Editing needs the Tiller dashboard; try again later.</div>}
      <div className="hs-link"><div className="meta">Group or project</div><div className="meta">Tie charges together, like a trip or a remodel.</div>
        <div className="row">{targets.length > 3
          ? <select className="ans" aria-label="Link this charge to a group or project" value={selectedLinkTarget(linkedTo, pendingTarget)} disabled={!can} onChange={(e) => {
            if (e.target.value) { setPendingTarget(e.target.value); void link(e.target.value).then((message) => { if (message) setPendingTarget(null); }); }
          }}>
            <option value="">Pick a group</option>
            {targets.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}</select>
          : targets.map((x) => <button key={x.key} aria-pressed={linkedTo === x.key} disabled={!can || linkedTo === x.key} onClick={() => void link(x.key)}>{x.label}</button>)}
          {linkedTo && <button disabled={!can} onClick={() => void link(linkedTo, true)}>Unlink</button>}
          {!linkedTo && suggestedFor && <button disabled={!can} onClick={() => void link(suggestedFor, true)}>Not this one</button>}</div>
        <div className="row mo-newgroup"><input className="ans" value={group} onChange={(e) => setGroup(e.target.value)} placeholder="New group, e.g. Disneyland trip" aria-label="Name for a new group" maxLength={40} autoCapitalize="sentences" />
          <button disabled={!can || !group.trim()} onClick={() => void makeGroup()}>Create and link</button></div></div>
      {(row.amount ?? 0) < 0 && <div className="hs-link"><div className="meta">Bill</div>
        <BillMark id={row.id} marked={data.bill_flags?.[row.id]} send={go} can={can} /></div>}
      <div className="hs-link"><label className="field">Note<textarea className="ans" rows={2} value={note} onChange={(e) => { setTouched(true); setNote(e.target.value); }} maxLength={200} placeholder="What was this for?" aria-label="Note on this charge" /></label>
        <div className="row"><button disabled={!can || note.trim() === savedNote.trim()} onClick={() => void saveNote()}>{note.trim() || !savedNote ? "Save note" : "Clear note"}</button></div></div>
      {sent && <div className="meta ok">Sent. The desk applies it within 15 minutes.</div>}
      {err && <div className="meta err">{err}</div>}
    </div>;
}

/** Rename or delete a group made on the phone. Delete asks twice; the charges stay, only the grouping goes. */
function GroupTools({ gkey, label, send, can }: { gkey: string; label: string; send: Sender; can: boolean }) {
  const [name, setName] = useState(label);
  const [sure, setSure] = useState(false);
  const [msg, setMsg] = useState("");
  const run = async (p: Parameters<Sender>[0], ok: string) => { const m = await send(p); setMsg(m || ok); setSure(false); };
  return <div className="hs-link">
    <div className="row mo-newgroup"><input className="ans" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} aria-label={`New name for ${label}`} />
      <button disabled={!can || !name.trim() || name.trim() === label} onClick={() => void run(moneyGroupRename(gkey, name), "Rename sent. The desk applies it within 15 minutes.")}>Rename</button></div>
    <div className="row">{sure
      ? <><button className="danger" disabled={!can} onClick={() => void run(moneyGroupDelete(gkey), "Delete sent. The desk applies it within 15 minutes.")}>Yes, delete {label}</button><button onClick={() => setSure(false)}>Keep it</button></>
      : <button disabled={!can} onClick={() => setSure(true)}>Delete this group</button>}</div>
    {sure && <div className="meta">The charges stay; they just stop being in this group.</div>}
    {msg && <div className="meta ok">{msg}</div>}
  </div>;
}

function RecentRow({ row, data, send, can, normalMerchants, onMarkNormal }: { row: NonNullable<Money["recent"]>[number]; data: Money; send: Sender; can: boolean; normalMerchants: string[]; onMarkNormal: (key: string) => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(false);
  const lk = data.links, targets = lk?.targets ?? [], linkedTo = lk?.linked?.[row.id], suggestedFor = lk?.suggested?.[row.id];
  const label = (k?: string) => targets.find((x) => x.key === k)?.label ?? "";
  const savedNote = lk?.notes?.[row.id] ?? "";
  const shown = usePendingRecat(row.id, row.bucket, row.category);
  return <div className="hs-rec">
    <button className="hs-rec-head money-head" onClick={() => { setOpen(!open); setSaved(false); }} aria-expanded={open}>
      <span className="hs-rec-date">{row.date}</span><span>{row.merchant}</span><span className="hs-rec-min">{money(row.amount)}</span>
    </button>
    <div className="meta money-meta">{shown.bucket} / {shown.category}{shown.pending && <span className="chip info"> sent</span>}
      {linkedTo && <span className="chip ok"> {label(linkedTo)}</span>}
      {!linkedTo && suggestedFor && <button className="chip info lnkchip" onClick={() => void send(moneyLink(row.id, suggestedFor, false))} disabled={!can} aria-label={`Link to ${label(suggestedFor)}`}>Link to {label(suggestedFor)}?</button>}</div>
    {savedNote && !open && <div className="meta money-meta money-note">Note: {savedNote}</div>}
    {saved && !open && <div className="meta money-meta ok" role="status">✓ Category saved. The desk applies it within about 15 minutes.</div>}
    {open && <><ChargeEditor row={row} data={data} send={send} can={can} normalMerchants={normalMerchants} onMarkNormal={onMarkNormal} onSaved={() => { setOpen(false); setSaved(true); }} />
      <div className="btns"><button className="btn" onClick={() => setOpen(false)}>Close</button></div></>}
  </div>;
}

type Seg = "review" | "all" | "bills" | "notes" | "rules";

/** Activity, as the mock draws it: Review (what changed and needs a look), All charges (search, recategorize), Bills. */
export default function MoneyActivity({ data, send, can, bills, normalMerchants, setMerchantNormal, file, sendNote, sendDoc, go }: {
  data?: Money; send: Sender; can: boolean; bills?: Bill[]; normalMerchants: string[]; setMerchantNormal: (key: string, normal: boolean) => void; file?: MoneyFile; sendNote: NoteSender; sendDoc: DocSender; go?: (g: Go) => void;
}) {
  const [seg, setSeg] = useState<Seg>("review");
  const [q, setQ] = useState("");
  const [kind, setKind] = useState<string | null>(null);   // the Bills tab's kind filter (null: all)
  const review = reviewItems(data, normalMerchants);
  const [reviewNotice, setReviewNotice] = useState("");
  const [reviewNoticeKey, setReviewNoticeKey] = useState("");
  const [billFor, setBillFor] = useState("");   // the review card whose "It's a bill" choices are open
  const markNormal = async (key: string) => {
    setMerchantNormal(key, true);
    const message = await send(moneyOk(key));
    setReviewNoticeKey(key);
    setReviewNotice(message ? `Saved on this phone; the desk could not be updated: ${message}` : "Done. This merchant will not be flagged again.");
  };
  const undoNormal = async (key: string) => {
    setMerchantNormal(key, false);
    const message = await send(moneyOk(key, false));
    setReviewNoticeKey(key);
    setReviewNotice(message || "Undone. This merchant will show in Review again when flagged.");
  };
  const rules = file?.rules ?? [];
  const [removed, setRemoved] = useState<string[]>([]);
  const [ruleErr, setRuleErr] = useState("");
  const removeRule = async (key: string) => {
    const message = await send(moneyUnrule(key));
    setRuleErr(message);
    if (!message) setRemoved((r) => [...r, key]);
  };
  const [filter, setFilter] = useState(NO_FILTER);   // the text stays in q, which Review also sets
  const active = { ...filter, q };
  const filtered = isFiltered(active);
  const all = data?.recent ?? [];
  const recent = filterCharges(all, active);
  const found = totals(recent);
  const buckets = [...new Set(all.map((r) => r.bucket))].sort();
  const categories = [...new Set(all.filter((r) => !filter.bucket || r.bucket === filter.bucket).map((r) => r.category).filter(Boolean))].sort();
  const flows: [Flow, string][] = [["all", "All"], ["out", "Charges"], ["in", "Deposits"]];
  const clear = () => { setQ(""); setFilter(NO_FILTER); };
  const tabs: [Seg, string][] = [["review", `Review${review.length ? ` (${review.length})` : ""}`], ["all", "All charges"], ["bills", "Bills"], ["notes", "Notes"], ["rules", `Rules${rules.length ? ` (${rules.length})` : ""}`]];
  return <>
    <div className="mo-seg" role="group" aria-label="Activity view">
      {tabs.map(([k, label]) => <button key={k} aria-pressed={seg === k} onClick={() => setSeg(k)}>{label}</button>)}
    </div>

    {seg === "review" && (!data?.available ? <div className="empty">Activity is not available yet.</div> : review.length ? review.map((x) => <div className="card rv" key={reviewKey(x)}>
      <div className="split"><span><span className="chip warn">{x.label}</span>{reviewCategory(x) && <span className="chip info">{reviewCategory(x)}</span>}</span><span className="meta">{shortDate(x.date)}</span></div>
      <div className="split rv-t"><b>{x.merchant}</b><b className="mo-num">{money(x.amount == null ? null : Math.abs(x.amount))}</b></div>
      <div className="meta">{reviewWhy(x)}</div>
      <div className="btns">
        <button className="btn" onClick={() => { setFilter(NO_FILTER); setQ(x.merchant); setSeg("all"); }}>Change category</button>
        <button className="btn p" onClick={() => void markNormal(reviewKey(x))}>Looks fine</button>
      </div>
      {x.id && (x.amount ?? 0) < 0 && (billFor === x.id
        ? <BillMark id={x.id} marked={data.bill_flags?.[x.id]} send={send} can={can} onSaved={() => { setBillFor(""); void markNormal(reviewKey(x)); }} />
        : <div className="btns"><button className="btn" onClick={() => setBillFor(x.id!)}>It's a bill</button></div>)}
    </div>) : <div className="empty">Nothing to review. New merchants, large charges and repeats show up here.</div>)}

    {(seg === "review" || seg === "all") && reviewNotice && <div className="meta ok" role="status">{reviewNotice}{reviewNoticeKey && <button className="btn" onClick={() => void undoNormal(reviewNoticeKey)}>Undo</button>}</div>}

    {seg === "all" && <>
      <input className="search" type="search" placeholder="Search merchant, category or amount" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search charges" />
      <div className="mo-seg" role="group" aria-label="Charges or deposits">
        {flows.map(([k, label]) => <button key={k} aria-pressed={filter.flow === k} onClick={() => setFilter({ ...filter, flow: k })}>{label}</button>)}
      </div>
      <div className="mo-filters">
        <input className="ans" inputMode="decimal" placeholder="Min $" value={filter.min} onChange={(e) => setFilter({ ...filter, min: e.target.value })} aria-label="Smallest amount" />
        <input className="ans" inputMode="decimal" placeholder="Max $" value={filter.max} onChange={(e) => setFilter({ ...filter, max: e.target.value })} aria-label="Largest amount" />
        <select className="ans" value={filter.bucket} onChange={(e) => setFilter({ ...filter, bucket: e.target.value, category: "" })} aria-label="Account group">
          <option value="">All accounts</option>
          {buckets.map((b) => <option key={b} value={b}>{b === "AWT" ? "Rental (AWT)" : b}</option>)}
        </select>
        <select className="ans" value={filter.category} onChange={(e) => setFilter({ ...filter, category: e.target.value })} aria-label="Category">
          <option value="">All categories</option>
          {categories.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>
      {data?.available && <div className="meta mo-found" role="status">
        <span>{filtered ? `${recent.length} found · ${money(found.out)} charges · ${money(found.in)} deposits` : "Last 30 days"}</span>
        {filtered && <button className="lnk" onClick={clear}>Clear</button>}
      </div>}
      {(data?.links?.spent?.length ?? 0) > 0 && !filtered && <><h2>Groups and projects<small>spent so far, from linked charges</small></h2>
        {data!.links!.spent.map((s) => <details className="more" key={s.key}><summary><span>{s.label}<span className="meta"> · {s.n} charge{s.n === 1 ? "" : "s"}</span></span><span className="mo-num">{s.amount == null ? "–" : fmtK(s.amount)}</span></summary>
          {(s.rows?.length ?? 0) > 0 ? <div className="card flush">{s.rows!.map((r, i) => <div className="mo-row" key={`${r.date}-${i}`}>
            <span><span className="t">{r.merchant}</span><span className="meta"> · {shortDate(r.date)}</span></span><span className="mo-num">{money(r.amount)}</span></div>)}</div>
            : s.rows ? <div className="empty">No charges linked yet.</div> : null}
          {data!.links!.targets.find((t) => t.key === s.key)?.own && <GroupTools gkey={s.key} label={s.label} send={send} can={can} />}
        </details>)}
        <p className="note">Open a charge below to add it to a group, make a new group, or leave a note. Suggestions come from the merchant name.</p></>}
      {!data?.available ? <div className="empty">Activity is not available yet.</div>
        : recent.length ? <div className="card">{recent.map((row) => <RecentRow key={row.id} row={row} data={data} send={send} can={can} normalMerchants={normalMerchants} onMarkNormal={markNormal} />)}</div>
        : <div className="empty">{filtered ? "No charges match in the last 30 days." : "No recent transactions."}</div>}
      {data?.available && !filtered && <>
        <h2>This week</h2>
        {data.week?.length ? <div className="card">{data.week.map((item, i) => <div className="money-row" key={`${item.bucket}-${item.category}-${i}`}>
          <div className="t">{item.category} ({item.bucket})</div>
          <div>{money(item.this_week)}{item.ratio != null ? ` · ${item.ratio.toFixed(1)}x usual` : ""}</div>
        </div>)}</div> : <div className="empty">No weekly totals.</div>}
        {data.edits?.length ? <><h2>Your edits</h2><div className="card">{data.edits.map((edit, i) => <div className="money-row" key={`${edit.id}-${edit.at}-${i}`}>
          <div>{edit.date} · {edit.merchant}</div><div className="meta">{edit.undo ? "undone" : `${edit.from} → ${edit.to}`}{edit.rule ? " · and future charges" : ""}</div>
        </div>)}</div></> : null}
      </>}
    </>}

    {seg === "rules" && <>
      <p className="note">Rules you made with "Also use this for this merchant". Removing one stops it sorting future charges and puts back the charges it changed. Charges you changed by hand stay as you set them.</p>
      {rules.length === 0 ? <div className="meta">No rules yet. Change a category and tick "Also use this for this merchant" to make one.</div>
        : <div className="card">{rules.map((r) => <div className="mo-step" key={r.key}>
          <div className="mo-split"><span><b>{r.key}</b><span className="meta block">{r.bucket} / {r.category} · made {shortDate(r.made)} · changed {r.changed} charge{r.changed === 1 ? "" : "s"}</span></span>
            <button className="nt-rm" disabled={!can || removed.includes(r.key)} onClick={() => void removeRule(r.key)}>{removed.includes(r.key) ? "Sent" : "Remove"}</button></div>
        </div>)}</div>}
      {removed.length > 0 && <div className="meta ok">Sent. The desk applies it within 15 minutes.</div>}
      {ruleErr && <div className="meta err">{ruleErr}</div>}
    </>}

    {seg === "notes" && <MoneyNotes file={file} send={sendNote} sendDoc={sendDoc} can={can} />}

    {seg === "bills" && <>
      {(file?.recurring?.length ?? 0) > 0 && (() => {
        const all = file!.recurring!, kinds = file!.recurring_kinds ?? [];
        const shown = kind ? all.filter((b) => (b.kind ?? "Other") === kind) : all;
        const month = shown.reduce((s, b) => s + b.per_month, 0);
        const cadence: Record<string, string> = { weekly: "weekly", biweekly: "every 2 weeks", monthly: "monthly", quarterly: "quarterly", semiannual: "twice a year", yearly: "yearly" };
        return <>
          {kinds.length > 1 && <>
            <h2>By kind<small>tap one to filter</small></h2>
            <div className="card flush">{kinds.map((k) => <button className="mo-row tap" key={k.kind} aria-pressed={kind === k.kind} onClick={() => setKind(kind === k.kind ? null : k.kind)}>
              <span><span className="t">{kind === k.kind ? "✓ " : ""}{k.kind}</span><span className="meta"> · {k.count} {k.count === 1 ? "bill" : "bills"}</span></span>
              <span className="mo-num">{fmtK(k.per_month)}<small> /mo</small></span></button>)}</div>
          </>}
          <h2>{kind ?? "Recurring"}<small>{shown.length} {shown.length === 1 ? "bill" : "bills"} · about {fmtK(month)} a month, {fmtK(month * 12)} a year</small></h2>
          <div className="card flush">{shown.map((b) => {
            const body = <><span><span className="t">{b.name}</span><span className="meta"> · {cadence[b.cadence] ?? b.cadence}{b.varies ? `, averages ${fmtK(b.avg ?? b.amount)}` : ""} · next {shortDate(b.next)}</span>
              {b.kind && kind == null && <span className="chip info">{b.kind}</span>}</span>
              <span className="mo-num">{fmtK(b.amount)}{b.cadence !== "monthly" && <small> {fmtK(b.per_month)}/mo</small>}</span></>;
            const vendor = b.vendor ?? b.name;
            const hasPage = go && (file!.spend.charges ?? []).some((c) => c.v === vendor);   // the vendor page exists when the charges list has this name
            return hasPage ? <button className="mo-row tap" key={`${b.name}-${b.cadence}`} onClick={() => go!({ tab: "spending", vendor })} aria-label={`${b.name}: every charge`}>{body}</button>
              : <div className="mo-row" key={`${b.name}-${b.cadence}`}>{body}</div>;
          })}</div>
          {(file!.recurring_stopped?.length ?? 0) > 0 && <>
            <h2>Recently stopped<small>{file!.recurring_stopped!.length} {file!.recurring_stopped!.length === 1 ? "bill" : "bills"} that missed {file!.recurring_stopped!.length === 1 ? "its" : "their"} date</small></h2>
            <div className="card flush">{file!.recurring_stopped!.map((b) => <div className="mo-row" key={`stopped-${b.name}-${b.cadence}`}>
              <span><span className="t">{b.name}</span><span className="meta"> · {cadence[b.cadence] ?? b.cadence} · last charged {shortDate(b.last)}</span>
                {b.kind && <span className="chip info">{b.kind}</span>}</span>
              <span className="mo-num">{fmtK(b.amount)}</span></div>)}</div>
            <p className="note">Not counted in the monthly total above. If one ended on purpose there is nothing to do; if it should still be billing, check the account or policy.</p>
          </>}
          <p className="note">Found from your bank history: bills, subscriptions, insurance, utilities and memberships that repeat. These are autopay, so nothing here tracks payment. A bill that varies (a utility, the phone, a pay-per-mile policy) shows its 12-month average.</p>
        </>;
      })()}
      {bills?.length ? <><h2>Coming up</h2><div className="card flush">{bills.map((b, i) => <div className="mo-row" key={`${b.date}-${b.name}-${i}`}>
        <span><span className="t">{b.name}</span><span className="meta"> · {shortDate(b.date)} · {b.kind}</span></span>
        <span className="mo-num">{fmtK(b.amount)}</span>
      </div>)}</div></> : !file?.recurring?.length ? <div className="empty">No bills found yet.</div> : null}
    </>}
  </>;
}
