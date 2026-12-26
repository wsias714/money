import type { Go } from "./Chrome.tsx";
import { useEffect, useState } from "react";
import type { Money } from "./lib/snapshot.ts";
import type { Sender } from "./Answer.tsx";
import { merchantKey, moneyBill, moneyGroup, moneyGroupDelete, moneyGroupRename, moneyLink, moneyRecat, moneyTxnNote, moneyUndo, moneyUnrule, selectedLinkTarget } from "./lib/inbox.ts";
import type { Bill } from "./lib/moneyTypes.ts";
import { fmtK, shortDate } from "./lib/moneyFormat.ts";
import { filterCharges, isFiltered, NO_FILTER, totals, type Flow } from "./lib/chargeSearch.ts";
import { isWarning, reviewCategory, reviewWhy } from "./lib/review.ts";
import type { ReviewCard } from "./lib/review.ts";
import { toast } from "./Toast.tsx";
import { useDesk } from "./useDesk.ts";
import { pickerView, type RecatPick } from "./lib/recatPicker.ts";
import { BillMark } from "./MoneyBill.tsx";
import { ChargeLine } from "./SpendDrill.tsx";
import { forgetRecat, rememberRecat, usePendingRecat } from "./usePendingRecat.ts";
import type { MoneyFile } from "./lib/moneyTypes.ts";
import { MoneyNotes } from "./MoneyNotes.tsx";
import type { NoteSender } from "./MoneyNotes.tsx";
import type { DocSender } from "./MoneyTaxDocs.tsx";

const money = (n: number | null) => n == null ? "–" : new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n);

export type ChargeRow = { id: string; date: string; merchant: string; amount: number | null; bucket: string; category: string };

/** Sends an edit on one charge and does what follows from it: the screens show it at once, the charge leaves the review list, and a category change
    gets the confirmation bar with an Undo. Resolves to "" or why it was not sent. */
function useChargeSend(row: ChargeRow, send: Sender, onSaved?: () => void) {
  const desk = useDesk();
  const [sent, setSent] = useState(false), [err, setErr] = useState("");
  const go = async (p: Parameters<Sender>[0], project?: string) => {   // `project`: the name of the project being linked, for the bar
    const message = await send(p);
    setErr(message);
    setSent(!message);
    if (message) return message;
    const undone = "undo" in p && p.undo;
    const acts = p.kind === "money_recat" ? !undone : p.kind === "money_bill" ? p.cadence !== ""
      : p.kind === "money_link" && !undone && ("target" in p || "label" in p || "note" in p);
    const settled = acts ? desk?.review.settle(row.id, row.merchant) : null;
    if (p.kind === "money_recat") {
      if ("undo" in p) forgetRecat(row.id);
      else {
        const key = merchantKey(row.merchant), newRule = p.rule && !desk?.file?.rules?.some((r) => r.key === key);
        rememberRecat(row.id, [row.bucket, row.category], [p.bucket, p.category]);
        toast(`Saved: ${row.merchant} is ${p.category}.`, async () => {
          const failed = await send(moneyUndo(row.id)) || (newRule ? await send(moneyUnrule(key)) : "");
          if (failed) return failed;
          forgetRecat(row.id);
          return settled ? settled.undo() : "";
        });
        onSaved?.();
      }
    }
    if (p.kind === "money_link" && !undone && "target" in p && project) {
      const { target } = p;
      toast(`Saved: ${row.merchant} is in ${project}.`, async () => await send(moneyLink(row.id, target, true)) || (settled ? settled.undo() : ""));
    }
    if (p.kind === "money_link" && "label" in p) toast(`Saved: ${row.merchant} is in ${p.label}.`);   // a new group has no key until the desk makes it, so no Undo here
    if (p.kind === "money_bill" && p.cadence) toast(`Saved: ${row.merchant} is a bill.`, async () => await send(moneyBill(row.id, "")) || (settled ? settled.undo() : ""));
    return "";
  };
  return { go, sent, err };
}

/** Bucket, category and "also this merchant's others": the same picker on a review card and in the full editor. */
function CategoryPicker({ row: fileRow, data, can, go }: { row: ChargeRow; data: Money; can: boolean; go: Sender }) {
  // a change sent from this phone shows at once; the file only follows after the desk applies it
  const shown = usePendingRecat(fileRow.id, fileRow.bucket, fileRow.category);
  const row: ChargeRow = { ...fileRow, bucket: shown.bucket, category: shown.category };
  const [picked, setPicked] = useState<RecatPick | null>(null);   // null until the person touches the picker
  const [rule, setRule] = useState(false), [busy, setBusy] = useState(false);
  if (data.choices == null) return <div className="meta">Editing needs the Tiller dashboard; try again later.</div>;
  const pick = pickerView(data.choices, row, picked);
  const edited = shown.pending || (data.edits?.some((e) => e.id === row.id && e.ok && !e.undo) ?? false);
  const key = merchantKey(row.merchant);
  const sameMerchant = key.length >= 5 ? (data.recent ?? []).filter((r) => r.id !== row.id && merchantKey(r.merchant) === key).length : 0;
  const run = async (p: Parameters<Sender>[0]) => { setBusy(true); const failed = await go(p); setBusy(false); if (!failed) setPicked(null); };   // back to what the charge has now
  return <>
    <div className="rv-pick">
      <label className="field">Bucket<select className="ans" value={pick.bucket} onChange={(e) => setPicked({ bucket: e.target.value, category: "" })}>
        {pick.bucketHint && <option value="" disabled>{pick.bucketHint}</option>}
        {pick.buckets.map((key) => <option key={key} value={key}>{key}</option>)}
      </select></label>
      <label className="field">Category<select className="ans" value={pick.category} onChange={(e) => setPicked({ bucket: pick.bucket, category: e.target.value })}>
        {pick.categoryHint && <option value="" disabled>{pick.categoryHint}</option>}
        {pick.categories.map((item) => <option key={item} value={item}>{item}</option>)}
      </select></label>
    </div>
    {key.length >= 5 && <label className="check"><input type="checkbox" checked={rule} onChange={(e) => setRule(e.target.checked)} />
      <span>Also use this for this merchant's other and future charges<span className="meta block">{sameMerchant} other in the last 30 days; the desk also fixes older ones</span></span></label>}
    <div className="row"><button className="primary" disabled={!can || !pick.canSend || busy} onClick={() => void run(moneyRecat(row.id, pick.bucket, pick.category, rule && key.length >= 5))}>{busy ? "Sending…" : "Send"}</button>
      {edited && <button disabled={!can || busy} onClick={() => void run(moneyUndo(row.id))}>Undo my edit</button>}</div>
  </>;
}

/** Put a charge in a project or group: one tap on its name, or a new group. The same on a review card and in the full editor. */
function ProjectPicker({ row, data, can, go }: { row: ChargeRow; data: Money; can: boolean; go: (p: Parameters<Sender>[0], project?: string) => Promise<string> }) {
  const lk = data.links, targets = lk?.targets ?? [], linkedTo = lk?.linked?.[row.id], suggestedFor = lk?.suggested?.[row.id];
  const [pending, setPending] = useState<string | null>(null), [busy, setBusy] = useState(false), [group, setGroup] = useState("");
  useEffect(() => { if (pending === linkedTo) setPending(null); }, [linkedTo, pending]);
  const shown = selectedLinkTarget(linkedTo, pending);
  const link = async (key: string, name: string) => { setBusy(true); setPending(key); if (await go(moneyLink(row.id, key, false), name)) setPending(null); setBusy(false); };
  const unlink = async (key: string) => { setBusy(true); if (!(await go(moneyLink(row.id, key, true)))) setPending(null); setBusy(false); };
  return <>
    <div className="pj-chips" role="group" aria-label="Project or group">
      {targets.map((x) => <button key={x.key} aria-pressed={shown === x.key} disabled={!can || busy || shown === x.key} onClick={() => void link(x.key, x.label)}>{x.label}{!shown && suggestedFor === x.key ? " (suggested)" : ""}</button>)}
    </div>
    {(linkedTo || suggestedFor) && <div className="row">
      {linkedTo && <button disabled={!can || busy} onClick={() => void unlink(linkedTo)}>Unlink</button>}
      {!linkedTo && suggestedFor && <button disabled={!can || busy} onClick={() => void unlink(suggestedFor)}>Not this one</button>}
    </div>}
    <div className="row mo-newgroup"><input className="ans" value={group} onChange={(e) => setGroup(e.target.value)} placeholder="New group, e.g. Disneyland trip" aria-label="Name for a new group" maxLength={40} autoCapitalize="sentences" />
      <button disabled={!can || busy || !group.trim()} onClick={() => void go(moneyGroup(row.id, group))}>Create and link</button></div>
  </>;
}

/** Everything you can do to one charge: recategorize (and make a merchant rule), put it in a group, leave a note. Works on any charge with an id, whatever its age. */
export function ChargeEditor({ row, data, send, can, onSaved }: { row: ChargeRow; data: Money; send: Sender; can: boolean; onSaved?: () => void }) {
  const { go, sent, err } = useChargeSend(row, send, onSaved);
  const lk = data.links;
  const savedNote = lk?.notes?.[row.id] ?? "";
  const [note, setNote] = useState(savedNote);
  const [touched, setTouched] = useState(false);
  useEffect(() => { if (!touched) setNote(savedNote); }, [savedNote, touched]);   // a note that arrives after the row opened fills the box unless Wade is already typing
  const saveNote = () => go(moneyTxnNote(row.id, note));
  return <div className="hs-rec-body">
      <CategoryPicker row={row} data={data} can={can} go={go} />
      <div className="hs-link"><div className="meta">Group or project</div><div className="meta">Tie charges together, like a trip or a remodel.</div>
        <ProjectPicker row={row} data={data} can={can} go={go} /></div>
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

function RecentRow({ row, data, send, can }: { row: NonNullable<Money["recent"]>[number]; data: Money; send: Sender; can: boolean }) {
  const [open, setOpen] = useState(false);
  const lk = data.links, targets = lk?.targets ?? [], linkedTo = lk?.linked?.[row.id], suggestedFor = lk?.suggested?.[row.id];
  const label = (k?: string) => targets.find((x) => x.key === k)?.label ?? "";
  const savedNote = lk?.notes?.[row.id] ?? "";
  const shown = usePendingRecat(row.id, row.bucket, row.category);
  return <div className="hs-rec">
    <button className="hs-rec-head money-head" onClick={() => setOpen(!open)} aria-expanded={open}>
      <span className="hs-rec-date">{row.date}</span><span>{row.merchant}</span><span className="hs-rec-min">{money(row.amount)}</span>
    </button>
    <div className="meta money-meta">{shown.bucket} / {shown.category}{shown.pending && <span className="chip info"> sent</span>}
      {linkedTo && <span className="chip ok"> {label(linkedTo)}</span>}
      {!linkedTo && suggestedFor && <button className="chip info lnkchip" onClick={() => void send(moneyLink(row.id, suggestedFor, false))} disabled={!can} aria-label={`Link to ${label(suggestedFor)}`}>Link to {label(suggestedFor)}?</button>}</div>
    {savedNote && !open && <div className="meta money-meta money-note">Note: {savedNote}</div>}
    {open && <><ChargeEditor row={row} data={data} send={send} can={can} onSaved={() => setOpen(false)} />
      <div className="btns"><button className="btn" onClick={() => setOpen(false)}>Close</button></div></>}
  </div>;
}

/** One charge that needs a look: what it is, why, and the answers on one row. The category and the project are set right here. */
function ReviewRow({ card, data, send, can, onFine }: { card: ReviewCard; data: Money; send: Sender; can: boolean; onFine: () => void }) {
  const x = card.items[0], why = reviewWhy(card.items), cat = reviewCategory(x);
  const row: ChargeRow = { id: x.id ?? "", date: x.date, merchant: x.merchant, amount: x.amount, bucket: x.bucket, category: x.category || x.sub_category || "" };
  const { go, err } = useChargeSend(row, send);
  const [open, setOpen] = useState<"cat" | "project" | "bill" | null>(null);
  const flip = (k: "cat" | "project" | "bill") => setOpen(open === k ? null : k);
  return <div className="card rv">
    <div className="split"><b className="rv-who">{x.merchant}</b><b className="mo-num">{money(x.amount == null ? null : Math.abs(x.amount))}</b></div>
    <div className="rv-why">{card.items.map((t) => <span key={t.kind} className={`chip ${isWarning(t) ? "bad" : "warn"}`}>{t.label}</span>)}
      <span className="meta">{shortDate(x.date)}{cat ? ` · ${cat}` : ""}{x.bucket === "AWT" ? " · AWT" : ""}{why ? ` · ${why}` : ""}</span></div>
    <div className="btns">
      {x.id && <button className="btn" aria-expanded={open === "cat"} onClick={() => flip("cat")}>Category</button>}
      {x.id && data.links && <button className="btn" aria-expanded={open === "project"} onClick={() => flip("project")}>Project</button>}
      {x.id && (x.amount ?? 0) < 0 && <button className="btn" aria-expanded={open === "bill"} onClick={() => flip("bill")}>Bill</button>}
      <button className="btn p" onClick={onFine}>Looks fine</button>
    </div>
    {open === "cat" && <CategoryPicker row={row} data={data} can={can} go={go} />}
    {open === "project" && <ProjectPicker row={row} data={data} can={can} go={go} />}
    {open === "bill" && <BillMark id={row.id} marked={data.bill_flags?.[row.id]} send={go} can={can} />}
    {err && <div className="meta err">{err}</div>}
  </div>;
}

type Seg = "review" | "all" | "bills" | "notes" | "rules";

/** Activity, as the mock draws it: Review (what changed and needs a look), All charges (search, recategorize), Bills. */
export default function MoneyActivity({ data, send, can, bills, file, sendNote, sendDoc, go, initial }: {
  data?: Money; send: Sender; can: boolean; bills?: Bill[]; file?: MoneyFile; sendNote: NoteSender; sendDoc: DocSender; go?: (g: Go) => void; initial?: Go["seg"];
}) {
  const [seg, setSeg] = useState<Seg>(initial ?? "review");
  const desk = useDesk(), cards = desk?.review.cards ?? [];
  const [q, setQ] = useState("");
  const [kind, setKind] = useState<string | null>(null);   // the Bills tab's kind filter (null: all)
  /** "Looks fine" on one card or on all of them: off the list at once, one Undo for the lot. */
  const fine = (which: ReviewCard[], said: string) => {
    const did = desk!.review.clear(which.flatMap((c) => c.items));
    toast(said, did.undo);
    void did.sent.then((failed) => { if (failed) toast(`Kept on this phone; the desk was not told. ${failed}`, did.undo); });
  };
  const rules = file?.rules ?? [];
  const [removed, setRemoved] = useState<string[]>([]);
  const [ruleErr, setRuleErr] = useState("");
  const removeRule = async (key: string) => {
    const message = await send(moneyUnrule(key));
    setRuleErr(message);
    if (!message) setRemoved((r) => [...r, key]);
  };
  const [filter, setFilter] = useState(NO_FILTER), [filtersOpen, setFiltersOpen] = useState(false);   // the search text stays in q
  const active = { ...filter, q };
  const filtered = isFiltered(active);
  const all = data?.recent ?? [];
  const recent = filterCharges(all, active);
  const found = totals(recent);
  const buckets = [...new Set(all.map((r) => r.bucket))].sort();
  const categories = [...new Set(all.filter((r) => !filter.bucket || r.bucket === filter.bucket).map((r) => r.category).filter(Boolean))].sort();
  const flows: [Flow, string][] = [["all", "All"], ["out", "Charges"], ["in", "Deposits"]];
  const more = [filter.min.trim(), filter.max.trim(), filter.bucket, filter.category].filter(Boolean).length;   // what the folded Filters hold
  const clear = () => { setQ(""); setFilter(NO_FILTER); };
  const tabs: [Seg, string][] = [["review", `Review${cards.length ? ` (${cards.length})` : ""}`], ["all", "All charges"], ["bills", "Bills"], ["notes", "Notes"], ["rules", `Rules${rules.length ? ` (${rules.length})` : ""}`]];
  return <>
    <div className="mo-seg" role="group" aria-label="Activity view">
      {tabs.map(([k, label]) => <button key={k} aria-pressed={seg === k} onClick={() => setSeg(k)}>{label}</button>)}
    </div>

    {seg === "review" && (!data?.available ? <div className="empty">Activity is not available yet.</div> : cards.length ? <>
      {cards.length > 1 && <button className="btn rv-all" onClick={() => fine(cards, `${cards.length} charges marked fine.`)}>All look fine ({cards.length})</button>}
      {cards.map((c) => <ReviewRow key={c.key} card={c} data={data} send={send} can={can} onFine={() => fine([c], `Looks fine: ${c.items[0].merchant}.`)} />)}
      <p className="note">Looks fine means this merchant is not flagged as new or large again. A possible duplicate, a price increase or a fee always is.</p>
    </> : <div className="empty">Nothing to review. New merchants, large charges and repeats show up here.</div>)}

    {seg === "all" && <>
      <div className="mo-find">
        <input className="search" type="search" placeholder="Search merchant, category or amount" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search charges" />
        <button className="btn" aria-expanded={filtersOpen} aria-controls="ac-filters" onClick={() => setFiltersOpen(!filtersOpen)}>Filters{more ? ` (${more})` : ""}</button>
      </div>
      <div className="mo-seg" role="group" aria-label="Charges or deposits">
        {flows.map(([k, label]) => <button key={k} aria-pressed={filter.flow === k} onClick={() => setFilter({ ...filter, flow: k })}>{label}</button>)}
      </div>
      {filtersOpen && <div className="mo-filters" id="ac-filters">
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
      </div>}
      {data?.available && <div className="meta mo-found" role="status">
        <span>{filtered ? `${recent.length} found · ${money(found.out)} charges · ${money(found.in)} deposits` : "Last 30 days"}</span>
        {filtered && <button className="lnk" onClick={clear}>Clear</button>}
      </div>}
      {(data?.links?.spent?.length ?? 0) > 0 && !filtered && <details className="more ac-groups"><summary><span>Groups and projects<span className="meta"> · {data!.links!.spent.length}</span></span></summary>
        {data!.links!.spent.map((s) => <details className="more" key={s.key}><summary><span>{s.label}<span className="meta"> · {s.n} charge{s.n === 1 ? "" : "s"}</span></span><span className="mo-num">{s.amount == null ? "–" : fmtK(s.amount)}</span></summary>
          {(s.rows?.length ?? 0) > 0 ? <div className="card flush">{s.rows!.map((r, i) => <ChargeLine key={`${r.date}-${i}`} c={{ d: r.date, a: r.amount ?? 0, v: r.merchant }} />)}</div>
            : s.rows ? <div className="empty">No charges linked yet.</div> : null}
          {data!.links!.targets.find((t) => t.key === s.key)?.own && <GroupTools gkey={s.key} label={s.label} send={send} can={can} />}
        </details>)}
        <p className="note">Open a charge below to add it to a group, make a new group, or leave a note. Suggestions come from the merchant name.</p></details>}
      {!data?.available ? <div className="empty">Activity is not available yet.</div>
        : recent.length ? <div className="card">{recent.map((row) => <RecentRow key={row.id} row={row} data={data} send={send} can={can} />)}</div>
        : <div className="empty">{filtered ? "No charges match in the last 30 days." : "No recent transactions."}</div>}
      {data?.available && !filtered && <>
        <h2>This week</h2>
        {data.week?.length ? <div className="card">{data.week.map((item, i) => <div className="money-row" key={`${item.bucket}-${item.category}-${i}`}>
          <div className="t">{item.category} ({item.bucket})</div>
          <div>{money(item.this_week)}{item.ratio != null ? ` · ${item.ratio.toFixed(1)}x usual` : ""}</div>
        </div>)}</div> : <div className="empty">No weekly totals.</div>}
        {data.edits?.length ? <><h2>Your edits</h2><div className="card">{data.edits.map((edit, i) => {
          const key = `${edit.id}-${edit.at}-${i}`, c = desk?.find({ d: edit.date, a: -(edit.amount ?? 0), v: edit.merchant, i: edit.id });
          const body = <><span className="t">{edit.date} · {edit.merchant}{c ? " ›" : ""}</span><span className="meta block">{edit.undo ? "undone" : `${edit.from} → ${edit.to}`}{edit.rule ? " · and future charges" : ""}</span></>;
          return c ? <button className="money-row tap" key={key} onClick={() => desk!.openCharge(c)}>{body}</button> : <div className="money-row" key={key}>{body}</div>;
        })}</div></> : null}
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
        const hasPage = (b: { name: string; vendor?: string }) => go && (file!.spend.charges ?? []).some((c) => c.v === (b.vendor ?? b.name));   // the vendor page exists when the charges list has this name
        return <>
          {kinds.length > 1 && <>
            <h2>By kind<small>tap one to filter</small></h2>
            <div className="card flush">{kinds.map((k) => <button className="mo-row tap" key={k.kind} aria-pressed={kind === k.kind} onClick={() => setKind(kind === k.kind ? null : k.kind)}><span className="mo-split">
              <span><span className="t">{kind === k.kind ? "✓ " : ""}{k.kind}</span><span className="meta"> · {k.count} {k.count === 1 ? "bill" : "bills"}</span></span>
              <span className="mo-num">{fmtK(k.per_month)}<small> /mo</small></span></span></button>)}</div>
          </>}
          <h2>{kind ?? "Recurring"}<small>{shown.length} {shown.length === 1 ? "bill" : "bills"} · about {fmtK(month)} a month, {fmtK(month * 12)} a year</small></h2>
          <div className="card flush">{shown.map((b) => {
            const body = <span className="mo-split"><span><span className="t">{b.name}</span><span className="meta"> · {cadence[b.cadence] ?? b.cadence}{b.varies ? `, averages ${fmtK(b.avg ?? b.amount)}` : ""} · next {shortDate(b.next)}</span>
              {b.kind && kind == null && <span className="chip info">{b.kind}</span>}</span>
              <span className="mo-num">{fmtK(b.amount)}{b.cadence !== "monthly" && <small> {fmtK(b.per_month)}/mo</small>}</span></span>;
            return hasPage(b) ? <button className="mo-row tap" key={`${b.name}-${b.cadence}`} onClick={() => go!({ tab: "spending", vendor: b.vendor ?? b.name })} aria-label={`${b.name}: every charge`}>{body}</button>
              : <div className="mo-row" key={`${b.name}-${b.cadence}`}>{body}</div>;
          })}</div>
          {(file!.recurring_stopped?.length ?? 0) > 0 && <>
            <h2>Recently stopped<small>{file!.recurring_stopped!.length} {file!.recurring_stopped!.length === 1 ? "bill" : "bills"} that missed {file!.recurring_stopped!.length === 1 ? "its" : "their"} date</small></h2>
            <div className="card flush">{file!.recurring_stopped!.map((b) => {
              const key = `stopped-${b.name}-${b.cadence}`;
              const body = <span className="mo-split"><span><span className="t">{b.name}</span><span className="meta"> · {cadence[b.cadence] ?? b.cadence} · last charged {shortDate(b.last)}</span>
                {b.kind && <span className="chip info">{b.kind}</span>}</span>
                <span className="mo-num">{fmtK(b.amount)}</span></span>;
              return hasPage(b) ? <button className="mo-row tap" key={key} onClick={() => go!({ tab: "spending", vendor: b.vendor ?? b.name })} aria-label={`${b.name}: every charge`}>{body}</button> : <div className="mo-row" key={key}>{body}</div>;
            })}</div>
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
