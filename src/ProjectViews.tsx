/** Projects in pictures: a bar (paid solid, still to pay an empty outline), a ring for one project, and a timeline of payments. */
import "./pictures.css";
import { timeline } from "./lib/pictures.ts";
import type { ProjectPlan } from "./lib/moneyTypes.ts";
import { fmtFull, localDay } from "./lib/moneyFormat.ts";

interface Money3 { paid: number; planned: number; budget: number }
const label = (b: Money3) => `Paid ${fmtFull(b.paid)}, still planned ${fmtFull(b.planned)}, budget ${fmtFull(b.budget)}`;

export function ProjectBar({ paid, planned, budget }: Money3) {
  const max = Math.max(budget, paid + planned, 1), part = (v: number) => `${(Math.max(0, v) / max) * 100}%`, free = max - Math.max(0, paid) - planned;
  return <div className="pj-bar" role="img" aria-label={label({ paid, planned, budget })}>
    {paid > 0 && <i className={`paid${paid > budget ? " over" : ""}`} style={{ width: part(paid) }} />}
    {planned > 0 && <i className="due" style={{ width: part(planned) }} />}
    {free >= 1 && <i className="free" style={{ width: part(free) }} />}
  </div>;
}

export function ProjectRing({ paid, planned, budget }: Money3) {
  const r = 70, c = 2 * Math.PI * r, max = Math.max(budget, paid + planned, 1), len = (v: number) => (Math.max(0, Math.min(v, max)) / max) * c;
  const arc = (cls: string, from: number, v: number) => v > 0 && <circle className={cls} cx="84" cy="84" r={r} strokeDasharray={`${len(v)} ${c}`} strokeDashoffset={-len(from)} transform="rotate(-90 84 84)" />;
  const done = planned <= 0 && paid > 0;
  return <svg className="pj-ring" viewBox="0 0 168 168" role="img" aria-label={label({ paid, planned, budget })}>
    <circle className="free" cx="84" cy="84" r={r} />
    {arc("due", paid, planned)}
    {arc("hollow", paid, planned)}
    {arc("paid", 0, paid)}
    <text x="84" y="86">{fmtFull(done ? paid : planned)}</text>
    <text className="sub" x="84" y="106">{done ? "paid" : "still to pay"}</text>
  </svg>;
}

const W = 340, H = 30, PAD = 14;
const short = (ym: string) => new Date(`${ym}-01T00:00:00`).toLocaleDateString("en-US", { month: "short" });

/** A row per project, a dot per month with a payment, sized by amount: filled once paid, empty while owed. */
export function ProjectTimeline({ plans, open }: { plans: ProjectPlan[]; open: (planId: string) => void }) {
  const t = timeline(plans, localDay());
  if (!t.rows.length) return null;
  const step = (W - 2 * PAD) / Math.max(1, t.months.length - 1), x = (ym: string) => PAD + t.months.indexOf(ym) * step, now = localDay().slice(0, 7);
  const size = (v: number) => 3 + Math.sqrt(v / t.max) * 9;
  const band = (h: number) => t.months.includes(now) && <rect className="now" x={x(now) - 13} y="0" width="26" height={h} />;
  return <>
    <h2>When it is due<small>filled is paid</small></h2>
    <div className="card tl">
      <svg viewBox={`0 0 ${W} 16`} aria-hidden="true">{band(16)}{t.months.map((m) => <text key={m} x={x(m)} y="12" textAnchor="middle">{short(m)}</text>)}</svg>
      {t.rows.map((r) => <button className="tl-row" key={r.id} onClick={() => open(r.id)}
        aria-label={`${r.name}: ${r.dots.map((d) => `${short(d.month)} ${d.due > 0 ? `${fmtFull(d.due)} to pay` : ""}${d.paid > 0 ? ` ${fmtFull(d.paid)} paid` : ""}`).join(", ")}. Open`}>
        <span>{r.name}</span>
        <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
          {band(H)}
          <line className="rail" x1={PAD} x2={W - PAD} y1={H / 2} y2={H / 2} />
          {r.dots.map((d) => <g key={d.month}>
            {d.due > 0 && <circle className={`due${d.late ? " late" : ""}`} cx={x(d.month)} cy={H / 2} r={size(d.paid + d.due)} />}
            {d.paid > 0 && <circle className="paid" cx={x(d.month)} cy={H / 2} r={d.due > 0 ? Math.max(3, size(d.paid)) : size(d.paid)} />}
          </g>)}
        </svg>
      </button>)}
    </div>
  </>;
}
