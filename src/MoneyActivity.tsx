import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import type { Money } from "./lib/snapshot.ts";
import type { Sender } from "./Answer.tsx";
import { merchantKey, moneyBill, moneyGroup, moneyLink, moneyOwed, moneyRecat, moneyTxnNote, moneyUndo, moneyUnrule, selectedLinkTarget } from "./lib/inbox.ts";
import { ASK, followNote, loadFollow, saveFollow } from "./lib/ask.ts";
import { shortDate } from "./lib/moneyFormat.ts";
import { shopName } from "./lib/shopName.ts";
import { everyCharge } from "./lib/allCharges.ts";
import { filterCharges, isFiltered, NO_FILTER, totals, type Flow } from "./lib/chargeSearch.ts";
import { isTransfer } from "./lib/transfers.ts";
import { plannedKeys } from "./lib/moneyProjects.ts";
import { isWarning, reviewCategory, reviewWhy } from "./lib/review.ts";
import type { ReviewCard } from "./lib/review.ts";
import { toast } from "./Toast.tsx";
import { useDesk } from "./useDesk.ts";
import { byLatest, likely } from "./lib/recatPicker.ts";
import { BillMark } from "./MoneyBill.tsx";
import { OwedMark } from "./MoneyOwed.tsx";
import { forgetRecat, rememberRecat, usePendingRecat } from "./usePendingRecat.ts";
import type { MoneyFile } from "./lib/moneyTypes.ts";
import { MoneyNotes } from "./MoneyNotes.tsx";
import MoneySheetRules from "./MoneySheetRules.tsx";
import type { NoteSender } from "./MoneyNotes.tsx";
import { Why } from "./Fold.tsx";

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
        toast(`Saved: ${shopName(row.merchant).name} is ${p.category}.`, async () => {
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
      toast(`Saved: ${shopName(row.merchant).name} is in ${project}.`, async () => await send(moneyLink(row.id, target, true)) || (settled ? settled.undo() : ""));
    }
    if (p.kind === "money_link" && "label" in p) toast(`Saved: ${shopName(row.merchant).name} is in ${p.label}.`);   // a new group has no key until the desk makes it, so no Undo here
    if (p.kind === "money_owed" && p.what && p.what !== "received") toast(`Saved: watching for ${p.what === "insurance" ? "insurance money" : `the ${p.what}`} from ${shopName(row.merchant).name}.`, async () => await send(moneyOwed(row.id, "")));
    if (p.kind === "money_bill" && p.cadence) toast(`Saved: ${shopName(row.merchant).name} is a bill.`, async () => await send(moneyBill(row.id, "")) || (settled ? settled.undo() : ""));
    return "";
  };
  return { go, sent, err };
}

/** The category, one tap: what the charge has, the likely ones, and the whole list behind More. The tap sends; the bar offers Undo. */
function CategoryPicker({ row: fileRow, data, can, go }: { row: ChargeRow; data: Money; can: boolean; go: Sender }) {
  // a change sent from this phone shows at once; the file only follows after the desk applies it
  const shown = usePendingRecat(fileRow.id, fileRow.bucket, fileRow.category);
  const desk = useDesk();
  const buckets = Object.keys(data.choices ?? {}).sort((a, b) => Number(b === "Personal") - Number(a === "Personal"));
  const [bucket, setBucket] = useState(buckets.includes(shown.bucket) ? shown.bucket : buckets[0] ?? "");
  const [rule, setRule] = useState(false), [busy, setBusy] = useState(false), [more, setMore] = useState(false), [find, setFind] = useState("");
  if (data.choices == null) return <div className="meta">Editing needs the Tiller dashboard; try again later.</div>;
  const offered = data.choices[bucket] ?? [], now = bucket === shown.bucket ? shown.category : "";
  const past = [...(desk?.file?.spend.charges ?? []).map((c) => ({ merchant: c.v, category: c.c ?? "" })), ...(data.recent ?? [])];
  const key = merchantKey(fileRow.merchant);
  const others = key.length >= 5 ? (data.recent ?? []).filter((r) => r.id !== fileRow.id && merchantKey(r.merchant) === key).length : 0;
  const edited = shown.pending || (data.edits?.some((e) => e.id === fileRow.id && e.ok && !e.undo) ?? false);
  const run = async (p: Parameters<Sender>[0]) => { setBusy(true); const failed = await go(p); setBusy(false); if (!failed) { setMore(false); setFind(""); } };
  const chip = (c: string) => <button key={c} aria-pressed={c === now} disabled={!can || busy || c === now} onClick={() => void run(moneyRecat(fileRow.id, bucket, c, rule && key.length >= 5))}>{c === now ? "✓ " : ""}{c}</button>;
  const found = offered.filter((c) => c.toLowerCase().includes(find.trim().toLowerCase()));
  return <div className="cat-pick">
    {buckets.length > 1 && <div className="mo-seg" role="group" aria-label="Whose charge">{buckets.map((b) => <button key={b} aria-pressed={bucket === b} onClick={() => setBucket(b)}>{b === "AWT" ? "Rental" : b}</button>)}</div>}
    {(!now || !offered.includes(now)) && shown.category && <div className="meta">Now: {shown.category}{bucket === shown.bucket ? "" : ` (${shown.bucket === "AWT" ? "Rental" : shown.bucket})`}</div>}
    {more ? <>
      <input className="ans cat-find" type="search" placeholder="Find a category" value={find} onChange={(e) => setFind(e.target.value)} aria-label="Find a category" />
      <div className="pj-chips" role="group" aria-label="All categories">{found.map(chip)}{found.length === 0 && <span className="meta">No category matches.</span>}</div>
    </> : <div className="pj-chips" role="group" aria-label="Category">
      {offered.includes(now) && chip(now)}{likely(offered, now, fileRow.merchant, past).map(chip)}
      <button className="more-chip" onClick={() => setMore(true)}>All categories</button>
    </div>}
    {key.length >= 5 && <label className="check"><input type="checkbox" checked={rule} onChange={(e) => setRule(e.target.checked)} />
      <span>Also use my pick for this store's other and future charges<span className="meta block">{others} other in the last 30 days; the desk also fixes older ones</span></span></label>}
    {edited && <div className="row"><button disabled={!can || busy} onClick={() => void run(moneyUndo(fileRow.id))}>Undo my edit</button></div>}
  </div>;
}

/** Put a charge in a project or group: one tap on its name, or a new group. The same on a review card and in the full editor. */
function ProjectPicker({ row, data, can, go }: { row: ChargeRow; data: Money; can: boolean; go: (p: Parameters<Sender>[0], project?: string) => Promise<string> }) {
  const lk = data.links, targets = lk?.targets ?? [], linkedTo = lk?.linked?.[row.id], suggestedFor = lk?.suggested?.[row.id];
  const [pending, setPending] = useState<string | null>(null), [busy, setBusy] = useState(false), [group, setGroup] = useState(""), [more, setMore] = useState(false);
  useEffect(() => { if (pending === linkedTo) setPending(null); }, [linkedTo, pending]);
  const shown = selectedLinkTarget(linkedTo, pending);
  const isNew = (key: string) => key.startsWith("new:");   // made on this phone, not yet on the desk
  const link = async (key: string, name: string) => { setBusy(true); setPending(key); if (await go(isNew(key) ? moneyGroup(row.id, name) : moneyLink(row.id, key, false), name)) setPending(null); setBusy(false); };
  const unlink = async (key: string) => { setBusy(true); if (!(await go(moneyLink(row.id, key, true)))) setPending(null); setBusy(false); };
  // the one it is in, the one the desk suggests, then the latest used
  const order = [...new Set([shown, suggestedFor, ...byLatest(targets.map((x) => x.key), lk?.spent ?? [])])].filter((k): k is string => targets.some((x) => x.key === k));
  // projects being planned apart from plain tags: what a charge counts toward, and what it is only filed with
  const planned = plannedKeys(useDesk()?.file?.project_plans);
  const projects = order.filter((k) => planned.has(k)), tags = order.filter((k) => !planned.has(k));
  const chips = (keys: string[], label: string, first: number) => keys.length > 0 && <><div className="meta">{label}</div><div className="pj-chips" role="group" aria-label={label}>
    {(more ? keys : keys.slice(0, first)).map((k) => { const x = targets.find((t) => t.key === k)!; return <button key={k} aria-pressed={shown === k} disabled={!can || busy || shown === k} onClick={() => void link(k, x.label)}>{shown === k ? "✓ " : ""}{x.label}{!shown && suggestedFor === k ? " (suggested)" : ""}</button>; })}
  </div></>;
  return <>
    {chips(projects, "Planned project", 3)}
    {chips(tags, "Tag", 3)}
    {!more && <div className="pj-chips"><button className="more-chip" onClick={() => setMore(true)}>{projects.length > 3 || tags.length > 3 ? "All, or a new tag" : "New tag"}</button></div>}
    {(linkedTo || suggestedFor) && <div className="row">
      {linkedTo && !isNew(linkedTo) && <button disabled={!can || busy} onClick={() => void unlink(linkedTo)}>Unlink</button>}
      {!linkedTo && suggestedFor && <button disabled={!can || busy} onClick={() => void unlink(suggestedFor)}>Not this one</button>}
    </div>}
    {more && <div className="row mo-newgroup"><input className="ans" value={group} onChange={(e) => setGroup(e.target.value)} placeholder="New tag, e.g. birthday party" aria-label="Name for a new tag" maxLength={40} autoCapitalize="sentences" />
      <button disabled={!can || busy || !group.trim()} onClick={() => void go(moneyGroup(row.id, group))}>Create and link</button></div>}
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
      <div className="hs-link"><div className="meta">A tag only keeps charges together, like a trip. A planned project also counts them against its budget.</div>
        <ProjectPicker row={row} data={data} can={can} go={go} /></div>
      {(row.amount ?? 0) < 0 && data.owed && <div className="hs-link"><div className="meta">Money coming back</div>
        <OwedMark key={row.id} id={row.id} spent={-(row.amount ?? 0)} owed={data.owed.find((o) => o.id === row.id)} send={go} can={can} /></div>}
      {(row.amount ?? 0) < 0 && <div className="hs-link"><div className="meta">Bill</div>
        <BillMark id={row.id} marked={data.bill_flags?.[row.id]} send={go} can={can} /></div>}
      <div className="hs-link"><label className="field">Note<textarea className="ans" rows={2} value={note} onChange={(e) => { setTouched(true); setNote(e.target.value); }} maxLength={200} placeholder="What was this for?" aria-label="Note on this charge" /></label>
        <div className="row"><button disabled={!can || note.trim() === savedNote.trim()} onClick={() => void saveNote()}>{note.trim() || !savedNote ? "Save note" : "Clear note"}</button></div></div>
      {sent && <div className="meta ok">Saved. The desk applies it within 15 minutes of getting it.</div>}
      {err && <div className="meta err">{err}</div>}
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
      <span className="hs-rec-date">{shortDate(row.date)}</span><span>{shopName(row.merchant).name}</span><span className="hs-rec-min">{money(row.amount)}</span>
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
  // A warning asks its own question. Saying no leaves the card here, with a note on the charge, until it is marked done.
  const warning = card.items.find(isWarning), ask = warning && ASK[warning.kind];
  const [follow, setFollow] = useState(() => loadFollow().includes(card.key));
  const [sending, setSending] = useState(false), [noteErr, setNoteErr] = useState("");
  const flag = async () => {
    setSending(true);
    const failed = await send(moneyTxnNote(row.id, followNote(data.links?.notes?.[row.id], ask!.note)));
    setSending(false); setNoteErr(failed);
    if (!failed) { saveFollow(card.key); setFollow(true); }
  };
  return <div className="card rv">
    <div className="split"><b className="rv-who">{shopName(x.merchant).name}</b><b className="mo-num">{money(x.amount == null ? null : Math.abs(x.amount))}</b></div>
    <div className="rv-why">{card.items.map((t) => <span key={t.kind} className={`chip ${isWarning(t) ? "bad" : "warn"}`}>{t.label}</span>)}
      <span className="meta">{shortDate(x.date)}{shopName(x.merchant).via ? ` · via ${shopName(x.merchant).via}` : ""}{cat ? ` · ${cat}` : ""}{x.bucket === "AWT" ? " · AWT" : ""}{why ? ` · ${why}` : ""}</span></div>
    {ask && (follow ? <div className="rv-ask"><span>{ask.then}</span><div className="btns"><button className="btn p" onClick={onFine}>Done</button></div></div>
      : <div className="rv-ask"><b>{ask.q}</b><div className="btns">
        <button className="btn p" onClick={onFine}>{ask.yes}</button>
        {x.id && data.links && <button className="btn" disabled={!can || sending} onClick={() => void flag()}>{ask.no}</button>}
      </div></div>)}
    <div className="btns">
      {x.id && <button className="btn" aria-expanded={open === "cat"} onClick={() => flip("cat")}>Category</button>}
      {x.id && data.links && <button className="btn" aria-expanded={open === "project"} onClick={() => flip("project")}>Tag</button>}
      {x.id && (x.amount ?? 0) < 0 && <button className="btn" aria-expanded={open === "bill"} onClick={() => flip("bill")}>Bill</button>}
      {!ask && <button className="btn p" onClick={onFine}>Looks fine</button>}
    </div>
    {noteErr && <div className="meta err">{noteErr}</div>}
    {open === "cat" && <CategoryPicker row={row} data={data} can={can} go={go} />}
    {open === "project" && <ProjectPicker row={row} data={data} can={can} go={go} />}
    {open === "bill" && <BillMark id={row.id} marked={data.bill_flags?.[row.id]} send={go} can={can} />}
    {err && <div className="meta err">{err}</div>}
  </div>;
}

export type ActivityView = "review" | "all" | "notes" | "rules";
type Seg = ActivityView;

/** Activity, as the mock draws it: Review (what changed and needs a look), All charges (search, recategorize), Bills. */
/** The view, search and list length as they were, for coming Back to them. */
export type ActivitySpot = { seg: Seg; q: string; filter: typeof NO_FILTER; shown: number };

export default function MoneyActivity({ data, send, can, file, sendNote, initial, spot, onSpot }: {
  spot?: ActivitySpot; onSpot?: (s: ActivitySpot) => void;
  data?: Money; send: Sender; can: boolean; file?: MoneyFile; sendNote: NoteSender; initial?: ActivityView;
}) {
  const [seg, setSeg] = useState<Seg>(spot?.seg ?? initial ?? "review");
  const desk = useDesk(), cards = desk?.review.cards ?? [];
  const [q, setQ] = useState(spot?.q ?? "");
  /** "Looks fine" on one card or on all of them: off the list at once, one Undo for the lot. */
  const fine = (which: ReviewCard[], said: string) => {
    const did = desk!.review.clear(which.flatMap((c) => c.items));
    toast(said, did.undo);
    void did.sent.then((failed) => { if (failed) toast(`Kept on this phone; the desk was not told. ${failed}`, did.undo); });
  };
  const rules = file?.rules ?? [];
  const ruleCount = rules.length + (file?.sheet_rules?.length ?? 0);
  const [removed, setRemoved] = useState<string[]>([]);
  const [ruleErr, setRuleErr] = useState("");
  const removeRule = async (key: string) => {
    const message = await send(moneyUnrule(key));
    setRuleErr(message);
    if (!message) setRemoved((r) => [...r, key]);
  };
  const [filter, setFilter] = useState(spot?.filter ?? NO_FILTER), [filtersOpen, setFiltersOpen] = useState(false);   // the search text stays in q
  const active = { ...filter, q };
  const filtered = isFiltered(active);
  const all = data?.recent ?? [];
  const every = useMemo(() => everyCharge(file, data), [file, data]);
  const recent = filtered ? filterCharges(every, active) : all.filter((r) => !isTransfer(r.category));
  const moves = filter.flow === "xfer";
  // a search that also matches transfers says so, so a payment looked for is not missed
  const hidden = !moves && q.trim() ? filterCharges(every, { ...active, flow: "xfer" }).length : 0;
  const found = totals(recent);
  const [shown, setShown] = useState(spot?.shown ?? 60);
  useEffect(() => { onSpot?.({ seg, q, filter, shown }); }, [seg, q, filter, shown, onSpot]);
  const ids = new Set(all.map((r) => r.id));
  const buckets = [...new Set(every.map((r) => r.bucket))].sort();
  const categories = [...new Set(every.filter((r) => isTransfer(r.category) === moves && (!filter.bucket || r.bucket === filter.bucket)).map((r) => r.category).filter(Boolean))].sort();
  const flows: [Flow, string][] = [["all", "All"], ["out", "Charges"], ["in", "Deposits"], ["xfer", "Transfers"]];
  const more = [filter.min.trim(), filter.max.trim(), filter.bucket, filter.category].filter(Boolean).length;   // what the folded Filters hold
  const clear = () => { setQ(""); setFilter(NO_FILTER); };
  const list = seg !== "notes" && seg !== "rules";   // Review on top of every charge; notes and rules are pages off it
  const find = useRef<HTMLDivElement>(null);
  useEffect(() => { if (initial === "all") { find.current?.scrollIntoView({ block: "start" }); find.current?.querySelector("input")?.focus({ preventScroll: true }); } }, [initial]);   // "All charges and search" lands on the search
  return <>
    {list ? <div className="ac-add"><button className="btn" onClick={() => { setSeg("notes"); window.scrollTo(0, 0); }}>+ Note, receipt or mileage</button></div>
      : <button className="backlink" onClick={() => setSeg("review")}>‹ Activity</button>}

    {list && !!data?.available && cards.length === 0 && !filtered && <p className="meta mo-quiet">Nothing to check: no charge is waiting on an answer.</p>}

    {list && !!data?.available && cards.length > 0 && <>
      {[cards.filter((c) => c.warning), cards.filter((c) => !c.warning)].map((group, i) => group.length > 0 && <Fragment key={i}>
        <h2>{i === 0 ? "Needs an answer" : "New or large"}<small>{group.length}</small></h2>
        {i === 1 && group.length > 1 && <button className="btn rv-all" onClick={() => fine(group, `${group.length} charges marked fine.`)}>These {group.length} look fine</button>}
        {group.map((c) => <ReviewRow key={c.key} card={c} data={data} send={send} can={can} onFine={() => fine([c], `Looks fine: ${shopName(c.items[0].merchant).name}.`)} />)}
      </Fragment>)}
      <Why>Looks fine means this merchant is not flagged as new or large again. A possible duplicate, a price rise or a fee is always asked, one at a time.</Why>
    </>}

    {list && <>
      <h2>All charges</h2>
      <div className="mo-find" ref={find}>
        <input className="search" type="search" placeholder="Store, amount, category, project, month" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search charges" />
        <button className="btn" aria-expanded={filtersOpen} aria-controls="ac-filters" onClick={() => setFiltersOpen(!filtersOpen)}>Filters{more ? ` (${more})` : ""}</button>
      </div>
      <div className="mo-seg" role="group" aria-label="Charges, deposits or transfers">
        {flows.map(([k, label]) => <button key={k} aria-pressed={filter.flow === k} onClick={() => setFilter({ ...filter, flow: k, category: (k === "xfer") === moves ? filter.category : "" })}>{label}</button>)}
      </div>
      {moves && <p className="meta">Card payments and moves between your own accounts, the last 30 days. They are left out of the other lists.</p>}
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
        <span>{!filtered ? "Last 30 days" : moves ? `${recent.length} transfer${recent.length === 1 ? "" : "s"} · ${money(found.out)} out · ${money(found.in)} in` : `${recent.length} found · ${money(found.out)} charges · ${money(found.in)} deposits`}</span>
        {filtered && <button className="lnk" onClick={clear}>Clear</button>}
      </div>}
      {hidden > 0 && <button className="lnk" onClick={() => setFilter({ ...filter, flow: "xfer", category: "" })}>{hidden} transfer{hidden === 1 ? "" : "s"} also match{hidden === 1 ? "es" : ""} ›</button>}
      {!data?.available ? <div className="empty">Activity is not available yet.</div>
        : recent.length ? <div className="card">{recent.slice(0, shown).map((row) => {
          if (ids.has(row.id)) return <RecentRow key={row.id} row={all.find((r) => r.id === row.id)!} data={data} send={send} can={can} />;
          const hit = desk?.find({ d: row.date, a: -(row.amount ?? 0), v: row.merchant, i: row.id || undefined, bucket: row.bucket });   // older than 30 days: it opens as its own page
          const body = <><span className="hs-rec-date">{shortDate(row.date)} {row.date.slice(0, 4)}</span><span>{shopName(row.merchant).name}</span><span className="hs-rec-min">{money(row.amount)}</span></>;
          return <div className="hs-rec" key={row.id || `${row.date}-${row.amount}-${row.merchant}`}>
            {hit ? <button className="hs-rec-head money-head" onClick={() => desk!.openCharge(hit)}>{body}</button> : <div className="hs-rec-head money-head">{body}</div>}
            <div className="meta money-meta">{row.category}</div>
          </div>;
        })}{recent.length > shown && <button className="btn" onClick={() => setShown(shown + 200)}>Show more ({recent.length - shown})</button>}</div>
        : <div className="empty">{filtered ? "No charge matches." : "No recent transactions."}</div>}
      {data?.available && !filtered && <>
        <h2>This week</h2>
        {data.week?.length ? <div className="card">{data.week.map((item, i) => <div className="money-row" key={`${item.bucket}-${item.category}-${i}`}>
          <div className="t">{item.category} ({item.bucket})</div>
          <div>{money(item.this_week)}{item.ratio != null ? ` · ${item.ratio.toFixed(1)}x usual` : ""}</div>
        </div>)}</div> : <div className="empty">No weekly totals.</div>}
        {data.edits?.length ? <><h2>Your edits</h2><div className="card">{data.edits.map((edit, i) => {
          const key = `${edit.id}-${edit.at}-${i}`, c = desk?.find({ d: edit.date, a: -(edit.amount ?? 0), v: edit.merchant, i: edit.id });
          const body = <><span className="t">{shortDate(edit.date)} · {shopName(edit.merchant).name}{c ? " ›" : ""}</span><span className="meta block">{edit.undo ? "undone" : `${edit.from} → ${edit.to}`}{edit.rule ? " · and future charges" : ""}</span></>;
          return c ? <button className="money-row tap" key={key} onClick={() => desk!.openCharge(c)}>{body}</button> : <div className="money-row" key={key}>{body}</div>;
        })}</div></> : null}
      </>}
    </>}

    {seg === "rules" && <>
      <h2>Made on this phone</h2>
      <Why>Rules you made with "Also use this for this merchant". Removing one stops it sorting future charges and puts back the charges it changed. Charges you changed by hand stay as you set them.</Why>
      {rules.length === 0 ? <div className="meta">No rules yet. Change a category and tick "Also use this for this merchant" to make one.</div>
        : <div className="card">{rules.map((r) => <div className="mo-step" key={r.key}>
          <div className="mo-split"><span><b>{r.key}</b><span className="meta block">{r.bucket} / {r.category} · made {shortDate(r.made)} · changed {r.changed} charge{r.changed === 1 ? "" : "s"}</span></span>
            <button className="nt-rm" disabled={!can || removed.includes(r.key)} onClick={() => void removeRule(r.key)}>{removed.includes(r.key) ? "Sent" : "Remove"}</button></div>
        </div>)}</div>}
      {removed.length > 0 && <div className="meta ok">Saved. The desk applies it within 15 minutes of getting it.</div>}
      {ruleErr && <div className="meta err">{ruleErr}</div>}
      <MoneySheetRules rules={file?.sheet_rules} held={file?.sheet_rules_held ?? 0} />
    </>}

    {list && ruleCount > 0 && <button className="btn ac-rules" onClick={() => { setSeg("rules"); window.scrollTo(0, 0); }}>Category rules ({ruleCount}) ›</button>}

    {seg === "notes" && <MoneyNotes file={file} send={sendNote} can={can} />}
  </>;
}
