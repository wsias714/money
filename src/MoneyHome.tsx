/** The Home screen under the net worth hero: what was spent, the savings rate, and what happened lately. */
import { useState } from "react";
import "./moneyScreens.css";
import { Sheet } from "./Chrome.tsx";
import { Charges, MonthList } from "./SpendDrill.tsx";
import type { Go } from "./Chrome.tsx";
import type { Insight, MoneyFile, PlanState } from "./lib/moneyTypes.ts";
import type { Money } from "./lib/snapshot.ts";
import { usePendingRecat } from "./usePendingRecat.ts";
import { useDesk } from "./useDesk.ts";
import { recentPlansWithin, weekly } from "./lib/moneyEngine.ts";
import { donutSlices, fullMonths, recentDays, savingsWindow } from "./lib/homeView.ts";
import type { Slice, Window } from "./lib/homeView.ts";
import { fmtFull, fmtK, shortDate } from "./lib/moneyFormat.ts";

const TONE: Record<Insight["tone"], { cls: string; icon: string; word: string }> = {
  good: { cls: "ok", icon: "▲", word: "Good" },
  watch: { cls: "warn", icon: "▼", word: "Watch" },
  info: { cls: "info", icon: "●", word: "Note" },
};

/** Where a desk insight sends you: the screen the desk named, else the one that explains its id. */
const insightGo = (x: Insight): Go | null => {
  const named = x.go_tab === "invest" ? "assets" : x.go_tab;   // the desk's older files still say "invest"
  const tab = named === "spending" || named === "plan" || named === "assets" || named === "activity" || named === "overview" ? named : null;
  if (!tab) return null;
  const sub = x.go_sub === "spend" || x.go_sub === "bal" || x.go_sub === "tax" || x.go_sub === "mix" || x.go_sub === "out" ? x.go_sub : undefined;
  return { tab, sub, cat: x.go_cat };
};

/** A pill, a bold title, a grey explanation. The desk sends `title`; without one, the first clause stands in. */
const split = (x: Insight): [string, string] => {
  if (x.title) return [x.title, x.text];
  const m = x.text.match(/^(.{8,60}?)(?::\s+|\.\s+)(.+)$/s);
  return m ? [m[1], m[2]] : [x.text, ""];
};

function Seg<T extends string>({ value, opts, set, label }: { value: T; opts: [T, string][]; set: (v: T) => void; label: string }) {
  return <div className="mo-seg" role="group" aria-label={label}>{opts.map(([k, l]) => <button key={k} aria-pressed={value === k} onClick={() => set(k)}>{l}</button>)}</div>;
}

const R = 46, C = 2 * Math.PI * R;

function Donut({ slices, total }: { slices: Slice[]; total: number }) {
  let before = 0;
  return <svg className="mo-donut" viewBox="0 0 120 120" role="img" aria-label={`Spending ${fmtFull(total)}`}>
    {slices.map((s, i) => {
      const len = total > 0 ? (s.value / total) * C : 0, at = before;
      before += len;
      return <circle key={s.name} className={`sl sl${i % 6}`} cx="60" cy="60" r={R} strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-at} transform="rotate(-90 60 60)" />;
    })}
    <text x="60" y="65" textAnchor="middle">{fmtK(total)}</text>
  </svg>;
}

function Where({ m }: { m: MoneyFile }) {
  const d30 = m.savings_review?.composition?.d30;
  const [picked, setWin] = useState<Window | null>(null), [flex, setFlex] = useState<"all" | "flex">("all"), [open, setOpen] = useState<string | null>(null);
  const win: Window = picked ?? (d30 ? "30" : "90");
  const got = donutSlices(m, win, flex === "flex");
  if (!got) return null;
  const sel = got.slices.find((s) => s.name === open);
  const opts: [Window, string][] = [...(d30 ? [["30", "30 days"] as [Window, string]] : []), ["90", "3 months"], ["365", "12 months"]];
  return <>
    <h2>Where it went<small>{win === "30" && d30 ? `${shortDate(d30.from)} – ${shortDate(d30.to)}` : `last ${win === "90" ? 3 : 12} full months`}</small></h2>
    <div className="card">
      <Seg label="Period" value={win} set={setWin} opts={opts} />
      <div className="mo-where">
        <Donut slices={got.slices} total={got.total} />
        <div className="mo-legend">{got.slices.map((s, i) => <button key={s.name} onClick={() => setOpen(s.name)} aria-label={`${s.name}: ${fmtFull(s.value)}. Open`}>
          <span><i className={`mo-key sl${i % 6}`} />{s.name}</span><b>{fmtK(s.value)}</b></button>)}</div>
      </div>
      <Seg label="What is counted" value={flex} set={setFlex} opts={[["all", "Everything"], ["flex", "Without mortgage and childcare"]]} />
    </div>
    {sel && (win !== "30" && !sel.parts.length
      ? <Sheet title={`${sel.name}, ${fmtFull(sel.value)}`} onClose={() => setOpen(null)}>
        <h2>Last {win === "90" ? 3 : 12} full months<small>tap a month for its charges</small></h2>
        <MonthList windows={fullMonths(m, win === "90" ? 3 : 12) ?? []} names={[sel.name]} />
      </Sheet>
      : <Sheet title={`${sel.name}, ${fmtFull(sel.value)}`} onClose={() => setOpen(null)}>
        {sel.parts.length > 0
          ? <div className="card flush">{sel.parts.map((p) => <details className="mo-month" key={p.name}>
            <summary className="mo-split"><span>{p.name}</span><span className="mo-num">{fmtFull(p.value)} ›</span></summary>
            <Charges rows={p.charges} />
          </details>)}</div>
          : <div className="card flush"><Charges rows={sel.charges} /></div>}
      </Sheet>)}
  </>;
}

/** Twelve monthly bars, the last three solid, with the 12-month rate and the target as lines. */
function RateBars({ months, rate12, target }: { months: NonNullable<ReturnType<typeof savingsWindow>>["months"]; rate12: number; target: number }) {
  const W = 320, H = 96, hi = Math.max(target, rate12, ...months.map((x) => x.rate), 0.01), lo = Math.min(0, ...months.map((x) => x.rate));
  const y = (v: number) => 4 + ((hi - v) / (hi - lo)) * H, step = W / months.length;
  const label = (ym: string) => new Date(`${ym}-01T00:00:00`).toLocaleDateString("en-US", { month: "short" });
  return <svg className="mo-rate-chart" viewBox={`0 0 ${W} ${H + 20}`} role="img" aria-label={`Monthly savings rate: ${months.map((x) => `${label(x.month)} ${Math.round(x.rate * 100)}%`).join(", ")}`}>
    {months.map((x, i) => <g key={x.month}>
      <rect className={x.last3 ? "bar cur" : "bar"} x={i * step + 4} width={step - 8} y={Math.min(y(x.rate), y(0))} height={Math.max(1, Math.abs(y(x.rate) - y(0)))} rx="2" />
      {x.lump && <circle className="lump" cx={i * step + step / 2} cy={Math.min(y(x.rate), y(0)) - 3} r="2" />}
      {(i === 0 || i === months.length - 1 || i === months.length - 3) && <text x={i * step + step / 2} y={H + 16} textAnchor="middle">{label(x.month)}</text>}
    </g>)}
    <line className="year" x1="0" x2={W} y1={y(rate12)} y2={y(rate12)} />
    <line className="target" x1="0" x2={W} y1={y(target)} y2={y(target)} />
  </svg>;
}

function SavingsCard({ m, target, onGo }: { m: MoneyFile; target: number; onGo: (g: Go) => void }) {
  const s = savingsWindow(m.savings_review?.monthly ?? []);
  if (!s) return null;
  const diff = Math.round(s.rate3 * 100) - Math.round(s.rate12 * 100);
  return <>
    <h2>Savings rate<small>last 3 full months</small></h2>
    <button className="card mo-card-tap" onClick={() => onGo({ tab: "spending", flow: "rate" })}>
      <span className="mo-split"><b className="mo-rate">{Math.round(s.rate3 * 100)}%</b><span className={`chip ${diff >= 0 ? "ok" : "warn"}`}>{diff >= 0 ? "▲" : "▼"} {Math.abs(diff)} pts vs 12-month {Math.round(s.rate12 * 100)}%</span></span>
      <RateBars months={s.months} rate12={s.rate12} target={target / 100} />
      <span className="meta">Dashed: your {target}% target. Solid: 12 months. A dot marks a bonus or third-paycheck month.</span>
    </button>
  </>;
}

function RecentRow({ r, open }: { r: NonNullable<Money["recent"]>[number]; open: () => void }) {
  const shown = usePendingRecat(r.id, r.bucket, r.category);   // a change sent from this phone shows until the desk has applied it
  return <button className="mo-row tap" onClick={open}>
    <span className="mo-split"><span className="mo-who"><span className="t">{r.merchant}</span><span className="meta">{shortDate(r.date)}{shown.category ? ` · ${shown.category}` : ""}{shown.pending ? " · sent" : ""}</span></span>
      <span className={`mo-num${(r.amount ?? 0) > 0 ? " mo-in" : ""}`}>{r.amount == null ? "–" : `${r.amount > 0 ? "+" : ""}${fmtFull(r.amount)}`}</span></span>
  </button>;
}

function RecentCard({ m, data, reviewCount, onGo }: { m: MoneyFile; data?: Money; reviewCount: number; onGo: (g: Go) => void }) {
  const rows = recentDays(data?.recent ?? [], m.data_through);
  const desk = useDesk();
  const all = () => onGo({ tab: "activity", seg: "all" });
  const open = (r: (typeof rows)[number]) => {
    const c = desk?.find({ d: r.date, a: -(r.amount ?? 0), v: r.merchant, i: r.id });
    if (c) desk!.openCharge(c); else all();
  };
  return <>
    <h2>Last 7 days<button className="lnk" onClick={reviewCount ? () => onGo({ tab: "activity", seg: "review" }) : all}>{reviewCount ? `${reviewCount} to review ›` : "Activity ›"}</button></h2>
    <div className="card flush">
      {rows.slice(0, 6).map((r) => <RecentRow key={r.id} r={r} open={() => open(r)} />)}
      {rows.length === 0 && <div className="meta p">No recent charges on this phone yet.</div>}
      <button className="mo-row tap" onClick={all}><span className="mo-split"><span className="t">{rows.length > 6 ? `All ${rows.length} and search` : "All charges and search"}</span><span aria-hidden="true">›</span></span></button>
    </div>
  </>;
}

function MoneyIn({ m, onGo }: { m: MoneyFile; onGo: (g: Go) => void }) {
  const [open, setOpen] = useState<string | null>(null);   // a source name, or "" for all deposits
  const x = m.savings_review?.money_in;
  if (!x) return null;
  const total = x.deposits.reduce((s, r) => s + r.a, 0), paid = x.deposits.reduce((s, r) => s + Math.max(0, r.a), 0);
  let before = 0;
  return <>
    <h2>Money in<small>pay deposited, last 30 days</small></h2>
    <div className="card">
      <button className="mo-row tap" onClick={() => setOpen("")}><span className="mo-split"><b>{fmtFull(total)}</b><span aria-hidden="true">›</span></span></button>
      {paid > 0 && <svg className="mo-stack" viewBox="0 0 100 6" preserveAspectRatio="none" aria-hidden="true">{x.deposits.map((r, i) => {
        const w = (Math.max(0, r.a) / paid) * 100, at = before;
        before += w;
        return <rect key={r.name} className={`sl${i % 6}`} x={at} y="0" width={w} height="6" />;
      })}</svg>}
      {x.deposits.map((r) => <button className="mo-row tap" key={r.name} onClick={() => setOpen(r.name)}><span className="mo-split"><span className="t">{r.name}</span><span className="mo-num">{fmtFull(r.a)} ›</span></span></button>)}
      {x.deposits.length === 0 && <div className="meta">No pay deposits in these 30 days.</div>}
      {x.monthly.length > 0 && <><div className="meta mo-sub">Also, in {new Date(`${x.month}-01T00:00:00`).toLocaleDateString("en-US", { month: "long" })} (last full month)</div>
        {x.monthly.map((r) => <button className="mo-row tap" key={r.name} onClick={() => onGo(r.name.startsWith("Rental") ? { tab: "assets", view: "bs" } : { tab: "spending", flow: "invest" })}><span className="mo-split"><span className="t">{r.name}</span><span className="mo-num">{fmtFull(r.a)} ›</span></span></button>)}</>}
    </div>
    {open != null && <Sheet title={open || "Pay deposits"} onClose={() => setOpen(null)}>
      <div className="card flush"><Charges moneyIn rows={x.deposits.filter((r) => !open || r.name === open).flatMap((r) => r.rows ?? [])} /></div>
    </Sheet>}
  </>;
}

const DISMISSED = "money-plan-dismissed";
const readDismissed = (): string[] => {
  try { const v: unknown = JSON.parse(localStorage.getItem(DISMISSED) ?? "[]"); return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []; } catch { return []; }
};

/** Plans changed in the last 48 hours. Clearing one hides that change; a later edit shows it again. */
function PlanChanges({ m, onGo }: { m: MoneyFile; onGo: (g: Go) => void }) {
  const [gone, setGone] = useState(readDismissed);
  const plans = recentPlansWithin(m, new Date()).filter((p) => !gone.includes(`${p.id}@${p.updated_at}`));
  if (!plans.length) return null;
  const clear = (key: string) => {
    const next = [...gone, key].slice(-40);
    setGone(next);
    try { localStorage.setItem(DISMISSED, JSON.stringify(next)); } catch { /* ignore */ }
  };
  return <>
    <h2>Plan changes<small>last 48 hours</small></h2>
    <div className="card flush">{plans.map((p) => <div className="mo-row mo-change" key={p.id}>
      <button className="mo-go" onClick={() => onGo({ tab: "plan", sub: "out" })}><span className="t">{p.name}</span><span className="meta"> · {fmtK(p.lines.reduce((s, x) => s + (x.in ? 0 : x.remaining), 0))} to pay{p.status === "idea" ? " · idea" : ""}</span></button>
      <button className="icon" onClick={() => clear(`${p.id}@${p.updated_at}`)} aria-label={`Clear ${p.name}`}>✕</button>
    </div>)}</div>
  </>;
}

export function MoneyOverviewBody({ m, plan, data, reviewCount, onGo }: { m: MoneyFile; plan: PlanState | null | undefined; data?: Money; reviewCount: number; onGo: (g: Go) => void }) {
  return <>
    <Where m={m} />
    <SavingsCard m={m} target={plan?.target ?? m.plan.target} onGo={onGo} />
    <RecentCard m={m} data={data} reviewCount={reviewCount} onGo={onGo} />
    <MoneyIn m={m} onGo={onGo} />
    <PlanChanges m={m} onGo={onGo} />
    {weekly(m.insights, new Date(), 1).map((x) => {
      const t = TONE[x.tone] ?? TONE.info;
      const [title, text] = split(x);
      const g = insightGo(x);
      const body = <><span className={`chip ${t.cls}`}><span aria-hidden="true">{t.icon} </span>{t.word}</span>
        <span className="ti">{title}</span>{text && <span className="tx">{text}</span>}{g && <span className="go">See details ›</span>}</>;
      return <div className="card flush" key={x.id}>{g ? <button className="mo-ins tap" onClick={() => onGo(g)}>{body}</button> : <div className="mo-ins">{body}</div>}</div>;
    })}
    <p className="note">Household totals include NCPT, as on the desk. NCPT shows totals only; its transactions stay on the desk.</p>
  </>;
}
