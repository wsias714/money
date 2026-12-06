import { useState } from "react";
import type { Money } from "./lib/snapshot.ts";
import type { Sender } from "./Answer.tsx";
import { moneyRecat, moneyUndo } from "./lib/inbox.ts";

const money = (n: number | null) => n == null ? "–" : new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n);
const signed = (n: number | null) => n == null ? "–" : n < 0 ? `-${money(Math.abs(n))}` : money(n);

function RecentRow({ row, data, send, can }: { row: NonNullable<Money["recent"]>[number]; data: Money; send: Sender; can: boolean }) {
  const choices = data.choices;
  const startBucket = choices && row.bucket in choices ? row.bucket : Object.keys(choices ?? {})[0] ?? row.bucket;
  const inList = (b: string, c: string) => (choices?.[b] ?? []).includes(c);
  const [open, setOpen] = useState(false);
  const [bucket, setBucket] = useState(startBucket);
  // start on the row's own category only when the picker offers it, so what is shown is what gets sent
  const [category, setCategory] = useState(inList(startBucket, row.category) ? row.category : choices?.[startBucket]?.[0] ?? "");
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState("");
  const canEdit = choices != null;
  const categories = choices?.[bucket] ?? [];
  const unchanged = bucket === row.bucket && category === row.category;
  const edited = data.edits?.some((e) => e.id === row.id && e.ok && !e.undo) ?? false;
  const go = async (p: Parameters<Sender>[0]) => {
    const message = await send(p);
    setErr(message);
    setSent(!message);
  };
  const submit = () => go(moneyRecat(row.id, bucket, category));
  const undo = () => go(moneyUndo(row.id));
  return <div className="hs-rec">
    <button className="hs-rec-head money-head" onClick={() => setOpen(!open)} aria-expanded={open}>
      <span className="hs-rec-date">{row.date}</span><span>{row.merchant}</span><span className="hs-rec-min">{money(row.amount)}</span>
    </button>
    <div className="meta money-meta">{row.bucket} / {row.category}</div>
    {open && <div className="hs-rec-body">
      {canEdit ? <>
        <label className="field">Bucket<select className="ans" value={bucket} onChange={(e) => { setBucket(e.target.value); setCategory(choices?.[e.target.value]?.[0] ?? ""); }}>
          {Object.keys(choices ?? {}).map((key) => <option key={key} value={key}>{key}</option>)}
        </select></label>
        <label className="field">Category<select className="ans" value={category} onChange={(e) => setCategory(e.target.value)}>
          {categories.map((item) => <option key={item} value={item}>{item}</option>)}
        </select></label>
        <div className="row"><button className="primary" disabled={!can || !category || unchanged || !inList(bucket, category)} onClick={() => void submit()}>Send</button>
          {edited && <button disabled={!can} onClick={() => void undo()}>Undo my edit</button>}</div>
      </> : <div className="meta">Editing needs the Tiller dashboard; try again later.</div>}
      {sent && <div className="meta ok">Sent. The desk applies it within 15 minutes.</div>}
      {err && <div className="meta err">{err}</div>}
    </div>}
  </div>;
}

/** Activity: what changed, this week vs usual, recent rows with recategorize and undo (from the snapshot). */
export default function MoneyActivity({ data, send, can }: { data?: Money; send: Sender; can: boolean }) {
  if (!data?.available) return <div className="empty">Money is not available yet.</div>;
  return <>
    {data.data_through && <div className="stats">Data through {data.data_through}</div>}
    <h2>What changed</h2>
    {data.today?.length ? <div className="card">{data.today.map((item, i) => <div className="money-row" key={`${item.date}-${i}`}>
      <div className="t">{item.label}</div><div>{item.merchant} · {signed(item.amount)}</div>
      <div className="meta">{item.date}{item.usual != null ? ` · usually ${money(item.usual)}` : ""}</div>
    </div>)}</div> : <div className="empty">Nothing changed today.</div>}
    <h2>This week</h2>
    {data.week?.length ? <div className="card">{data.week.map((item, i) => <div className="money-row" key={`${item.bucket}-${item.category}-${i}`}>
      <div className="t">{item.category} ({item.bucket})</div>
      <div>{money(item.this_week)}{item.ratio != null ? ` · ${item.ratio.toFixed(1)}x usual` : ""}</div>
    </div>)}</div> : <div className="empty">No weekly totals.</div>}
    <h2>Recent</h2>
    {data.recent?.length ? <div className="card">{data.recent.map((row) => <RecentRow key={row.id} row={row} data={data} send={send} can={can} />)}</div> : <div className="empty">No recent transactions.</div>}
    <h2>Your edits</h2>
    {data.edits?.length ? <div className="card">{data.edits.map((edit, i) => <div className="money-row" key={`${edit.id}-${edit.at}-${i}`}>
      <div>{edit.date} · {edit.merchant}</div><div className="meta">{edit.undo ? "undone" : `${edit.from} → ${edit.to}`}</div>
    </div>)}</div> : <div className="empty">No edits yet.</div>}
  </>;
}
