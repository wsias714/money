/** The Home screen under the net worth hero: what was spent, the savings rate, and what happened lately. */
import { catClass } from "./lib/catColor.ts";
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
import { monthView } from "./lib/spendView.ts";
import { Bar } from "./MoneyOverview.tsx";
import { fmtFull, fmtK, localDay, monthYear, shortDate } from "./lib/moneyFormat.ts";
import { nextUp, type Next } from "./lib/nextUp.ts";
import { shopName } from "./lib/shopName.ts";
import { daysLeft, dueWords } from "./lib/deferrals.ts";
import { StepTick } from "./WhereItGoes.tsx";
import { isLate, owedList, type Owed } from "./lib/owed.ts";
import { owedLine } from "./MoneyOwed.tsx";
import type { Sender } from "./Answer.tsx";
import { Why } from "./Fold.tsx";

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
  const drawn = slices.filter((s) => s.value > 0), whole = drawn.reduce((t, s) => t + s.value, 0);   // money back has no slice; the total in the middle has it taken off
  let before = 0;
  return <svg className="mo-donut" viewBox="0 0 120 120" role="img" aria-label={`Spending ${fmtFull(total)}`}>
    {drawn.map((s) => {
      const len = (s.value / whole) * C, at = before;
      before += len;
      return <circle key={s.name} className={`sl ${catClass(s.name)}`} cx="60" cy="60" r={R} strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-at} transform="rotate(-90 60 60)" />;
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
        <div className="mo-legend">{got.slices.map((s) => <button key={s.name} onClick={() => setOpen(s.name)} aria-label={`${s.name}: ${fmtFull(s.value)}. Open`}>
          <span><i className={`mo-key ${catClass(s.name)}`} />{s.name}</span><b>{fmtK(s.value)}</b></button>)}</div>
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
  return <>
    <h2>Savings rate<small>last 3 full months</small></h2>
    <button className="card mo-card-tap" onClick={() => onGo({ tab: "spending", flow: "rate" })}>
      <span className="mo-split"><b className="mo-rate">{Math.round(s.rate3 * 100)}%</b><span className="meta">12 months {Math.round(s.rate12 * 100)}%</span></span>
      <RateBars months={s.months} rate12={s.rate12} target={target / 100} />
      <span className="meta">Dashed: {target}% target · solid: 12 months · dot: extra-pay month</span>
    </button>
  </>;
}

function RecentRow({ r, open }: { r: NonNullable<Money["recent"]>[number]; open: () => void }) {
  const shown = usePendingRecat(r.id, r.bucket, r.category);   // a change sent from this phone shows until the desk has applied it
  return <button className="mo-row tap" onClick={open}>
    <span className="mo-split"><span className="mo-who"><span className="t">{shopName(r.merchant).name}</span><span className="meta">{shortDate(r.date)}{shown.category ? ` · ${shown.category}` : ""}{shown.pending ? " · sent" : ""}</span></span>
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
      {paid > 0 && <svg className="mo-stack" viewBox="0 0 100 6" preserveAspectRatio="none" aria-hidden="true">{x.deposits.map((r) => {
        const w = (Math.max(0, r.a) / paid) * 100, at = before;
        before += w;
        return <rect key={r.name} className={catClass(r.name)} x={at} y="0" width={w} height="6" />;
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

/** The dated money jobs, soonest first: three, and the rest on a tap. */
function NextUp({ m, onGo, send, can }: { m: MoneyFile; onGo: (g: Go) => void; send?: Sender; can?: boolean }) {
  const [all, setAll] = useState(false);
  const today = localDay(), items = nextUp(m, today), shown = all ? items : items.slice(0, 3);
  const open = (x: Next) => onGo(x.k === "bill"
    ? (m.spend.charges ?? []).some((c) => c.v === x.vendor) ? { tab: "spending", vendor: x.vendor } : { tab: "spending", bills: true }
    : { tab: "plan", sub: x.k === "plan" ? "out" : "tax" });
  const when = (x: Next) => x.date.length === 7 ? `${monthYear(x.date)}${x.k === "plan" && x.late ? " · late" : ""}` : `${new Date(`${x.date}T00:00:00`).toLocaleDateString("en-US", { weekday: "short" })} ${shortDate(x.date)} · ${x.k === "plan" && x.late ? "late" : dueWords(x.date, today)}`;
  const row = (x: Next) => <button className="mo-row tap" key={x.key} onClick={() => open(x)}><span className="mo-split">
    <span className="mo-who"><span className="t mo-wrap">{x.title}</span><span className={`meta${(x.date.length > 7 && daysLeft(x.date, today) <= 7) || (x.k === "plan" && x.late) ? " soon" : ""}`}>{when(x)}</span></span>
    {x.amount != null && <span className="mo-num">{fmtFull(x.amount)}</span>}</span></button>;
  return <>
    <h2>Next up</h2>
    <div className="card flush">
      {shown.map((x) => x.k === "todo" && send && m.tax.priorities
        ? <div className="mp-todo" key={x.key}>{row(x)}<StepTick year={m.tax.priorities.year} rows={[x.row]} send={send} can={can} /></div> : row(x))}
      {items.length === 0 && <div className="meta p">Nothing due in the next two weeks.</div>}
      {items.length > 3 && <button className="mo-row tap" onClick={() => setAll(!all)} aria-expanded={all}><span className="mo-split"><span className="t">{all ? "Show less" : `${items.length - 3} more`}</span><span aria-hidden="true">{all ? "‹" : "›"}</span></span></button>}
    </div>
  </>;
}

/** The month in progress against its plan, in one card. */
function ThisMonth({ m, onGo }: { m: MoneyFile; onGo: (g: Go) => void }) {
  const v = monthView(m, m.plan.budgets);
  if (!v) return null;
  const diff = v.spent - v.expected, on = Math.abs(diff) < v.target * 0.02, over = diff > 0 && !on;   // within 2% of the month is on pace
  const name = new Date(`${v.month}-01T00:00:00`).toLocaleDateString("en-US", { month: "long" });
  return <button className="card mo-card-tap mo-first" onClick={() => onGo({ tab: "spending" })} aria-label={`${name} so far: spent ${fmtFull(v.spent)}, plan ${fmtFull(v.target)}. Open Spending`}>
    <span className="meta">Spent in {name} so far, against the plan</span>
    <span className="mo-split"><b className="mo-rate">{fmtK(v.spent)}</b><span className={`chip ${over ? "warn" : "ok"}`}>{on ? "On pace" : `${fmtK(Math.abs(diff))} ${over ? "over" : "under"} pace`}</span></span>
    <Bar value={v.spent} max={Math.max(v.target, v.spent)} ticks={[v.expected]} tone={over ? "warn" : ""} label={`${fmtK(v.spent)} of ${fmtK(v.target)}`} />
    <span className="meta">Plan {fmtK(v.target)}; by {shortDate(v.through)} it expected {fmtK(v.expected)} ›</span>
  </button>;
}

/** Anything odd: charges with a warning by name, the rest of the review list as a count, and what the desk is watching this week. */
function NeedsLook({ data, watch, onGo }: { data?: Money; watch?: Insight; onGo: (g: Go) => void }) {
  const cards = useDesk()?.review.cards ?? [];
  if (!data?.available && !watch) return null;
  if (!cards.length && !watch) return <p className="meta mo-quiet">Nothing odd right now.</p>;
  const warned = cards.filter((c) => c.warning).slice(0, 3), rest = cards.length - warned.length;
  const review = () => onGo({ tab: "activity", seg: "review" }), g = watch && insightGo(watch), [title, text] = watch ? split(watch) : ["", ""];
  const body = <span className="mo-split"><span className={`mo-who${g ? " mo-brief" : ""}`}><span className="t mo-wrap">{title}</span>{text && <span className="meta">{text}</span>}</span><span className="chip warn">Watch</span></span>;
  return <>
    <h2>Needs a look</h2>
    <div className="card flush">
      {warned.map((c) => <button className="mo-row tap" key={c.key} onClick={review}><span className="mo-split"><span className="mo-who"><span className="t">{shopName(c.items[0].merchant).name}</span><span className="meta">{shortDate(c.items[0].date)}{c.items[0].amount == null ? "" : ` · ${fmtFull(Math.abs(c.items[0].amount))}`}</span></span><span className="chip bad">{c.items[0].label}</span></span></button>)}
      {rest > 0 && <button className="mo-row tap" onClick={review}><span className="mo-split"><span className="t">{rest} {warned.length ? "more " : ""}{rest === 1 ? "charge" : "charges"} to review</span><span aria-hidden="true">›</span></span></button>}
      {watch && (g ? <button className="mo-row tap" onClick={() => onGo(g)}>{body}</button> : <div className="mo-row">{body}</div>)}
    </div>
  </>;
}

/** Money owed back: the late ones first; tap one for its charge. */
function OwedCard({ data }: { data?: Money }) {
  const desk = useDesk(), today = localDay(), list = owedList(data?.owed ?? [], today);
  if (!list.length) return null;
  const open = (o: Owed) => { const c = desk?.find({ d: o.date, a: o.amount, v: o.merchant, i: o.id }); if (c) desk!.openCharge(c); };
  return <>
    <h2>Owed back<small>{fmtFull(list.filter((o) => !o.got).reduce((s, o) => s + o.amount, 0))} expected</small></h2>
    <div className="card flush">{list.map((o) => <button className="mo-row tap" key={o.id} onClick={() => open(o)}><span className="mo-split">
      <span className="mo-who"><span className="t">{shopName(o.merchant).name}</span><span className={`meta${isLate(o, today) ? " soon" : ""}`}>{owedLine(o, today)}</span></span>
      {o.got ? <span className="chip ok">Arrived</span> : isLate(o, today) ? <span className="chip bad">Late</span> : <span aria-hidden="true">›</span>}
    </span></button>)}</div>
  </>;
}

export function MoneyOverviewBody({ m, plan, data, reviewCount, onGo, send, can }: { m: MoneyFile; plan: PlanState | null | undefined; data?: Money; reviewCount: number; onGo: (g: Go) => void; send?: Sender; can?: boolean }) {
  const insights = weekly(m.insights, new Date(), 1);   // the week's one; a Watch goes up with what needs a look, the others stay below
  return <>
    <NextUp m={m} onGo={onGo} send={send} can={can} />
    <ThisMonth m={m} onGo={onGo} />
    <NeedsLook data={data} watch={insights.find((x) => x.tone === "watch")} onGo={onGo} />
    <OwedCard data={data} />
    <Where m={m} />
    <SavingsCard m={m} target={plan?.target ?? m.plan.target} onGo={onGo} />
    <RecentCard m={m} data={data} reviewCount={reviewCount} onGo={onGo} />
    <MoneyIn m={m} onGo={onGo} />
    <PlanChanges m={m} onGo={onGo} />
    {insights.filter((x) => x.tone !== "watch").map((x) => {
      const t = TONE[x.tone] ?? TONE.info;
      const [title, text] = split(x);
      const g = insightGo(x);
      const body = <><span className={`chip ${t.cls}`}><span aria-hidden="true">{t.icon} </span>{t.word}</span>
        <span className="ti">{title}</span>{text && <span className="tx">{text}</span>}{g && <span className="go">See details ›</span>}</>;
      return <div className="card flush" key={x.id}>{g ? <button className="mo-ins tap" onClick={() => onGo(g)}>{body}</button> : <div className="mo-ins">{body}</div>}</div>;
    })}
    <Why>Household totals include NCPT, as on the desk. NCPT shows totals only; its transactions stay on the desk.</Why>
  </>;
}
