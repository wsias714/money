/** Five weeks of money: darker days have more going out, a dot marks money coming in; tap a day for what is on it. */
import { useState } from "react";
import "./pictures.css";
import { calendar, level, type CalItem } from "./lib/calendar.ts";
import type { MoneyFile } from "./lib/moneyTypes.ts";
import type { Owed } from "./lib/owed.ts";
import { Sheet, type Go } from "./Chrome.tsx";
import BillSheet from "./BillSheet.tsx";
import ProjectPage from "./ProjectPage.tsx";
import { projectRows } from "./lib/moneyProjects.ts";
import { useDesk } from "./useDesk.ts";
import { fmtFull, fmtK, localDay, shortDate } from "./lib/moneyFormat.ts";
import { shopName } from "./lib/shopName.ts";

const KIND: Record<CalItem["kind"], string> = { bill: "bill", project: "project", tax: "tax", todo: "to do", payday: "payday", "due-in": "expected in" };
const short = (v: number) => (v >= 9950 ? `${Math.round(v / 1000)}k` : v >= 1000 ? `${(v / 1000).toFixed(1)}k` : `${Math.round(v)}`);
const month = (ym: string, style: "long" | "short" = "long") => new Date(`${ym}-01T00:00:00`).toLocaleDateString("en-US", { month: style });

function Row({ x, open }: { x: CalItem; open: (x: CalItem) => void }) {
  const name = x.kind === "due-in" && !x.name.includes(":") ? shopName(x.name).name : x.name;
  return <button className="cal-row" onClick={() => open(x)}>
    <span className="mo-who"><span className="t mo-wrap">{x.kind === "payday" ? `${x.name}, usual` : name}</span><span className="meta">{x.paid ? "paid" : KIND[x.kind]}{x.undated ? " · no day set" : ""}</span></span>
    <span className={`mo-num${x.in ? " cal-in" : ""}`}>{x.in ? "+" : ""}{fmtFull(x.amount)} ›</span>
  </button>;
}

export default function Calendar({ m, owed, go }: { m: MoneyFile; owed?: Owed[]; go?: (g: Go) => void }) {
  const today = localDay(), c = calendar(m, today, owed), [on, setOn] = useState<string | null>(null);
  const picked = on ? c.byDay.get(on) ?? [] : [];
  const desk = useDesk();
  const [bill, setBill] = useState<{ name: string; cadence: string } | null>(null), [plan, setPlan] = useState<string | null>(null);
  const row = plan && desk?.data?.links ? projectRows(desk.data.links, m.project_plans ?? []).find((r) => r.plan?.id === plan) : undefined;
  const open = (x: CalItem) => {
    const to = x.open;
    if (to.k === "bill") setBill(to);
    else if (to.k === "plan") { if (desk?.data?.links) setPlan(to.id); else go?.({ tab: "plan", sub: "proj" }); }
    else if (to.k === "owed") {
      const charge = desk?.find({ d: to.o.date, a: to.o.amount, v: to.o.merchant, i: to.o.id });
      if (charge) desk!.openCharge(charge); else go?.({ tab: "activity", seg: "all" });
    } else go?.({ tab: "plan", sub: to.k === "pay" ? "inc" : "tax" });
  };
  return <div className="card cal">
    <div className="cal-grid">
      {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => <span className="cal-head" key={i} aria-hidden="true">{d}</span>)}
      {c.days.map((day, i) => {
        const items = c.byDay.get(day) ?? [], out = items.filter((x) => !x.in).reduce((s, x) => s + x.amount, 0), into = items.some((x) => x.in);
        const n = Number(day.slice(8, 10));
        return <button key={day} className={`cal-day l${level(out)}${day < today ? " past" : ""}${day === today ? " today" : ""}${day === on ? " on" : ""}`} aria-pressed={day === on}
          onClick={() => setOn(day === on ? null : day)} aria-label={`${shortDate(day)}: ${items.length ? `${out ? `${fmtFull(out)} out` : ""}${into ? " money in" : ""}` : "nothing due"}`}>
          {into && <i />}<small>{n === 1 || i === 0 ? `${month(day.slice(0, 7), "short")} ${n}` : n}</small><b>{out ? short(out) : ""}</b>
        </button>;
      })}
    </div>
    <div className="cal-key"><span>Next five weeks: {fmtK(c.out)} dated to go out</span><span><i />money in{c.in ? ` ${fmtK(c.in)}` : ""}</span></div>
    {on && <div className="cal-list">
      <div className="meta">{new Date(`${on}T00:00:00`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}</div>
      {picked.length ? picked.map((x, i) => <Row key={`${x.name}-${i}`} x={x} open={open} />) : <div className="meta">Nothing due.</div>}
    </div>}
    {bill && <BillSheet m={m} name={bill.name} cadence={bill.cadence} go={go} close={() => setBill(null)} />}
    {row && desk && <Sheet title={row.name} onClose={() => setPlan(null)}><ProjectPage key={row.key} row={row} send={desk.send} can={desk.can} close={() => setPlan(null)} /></Sheet>}
  </div>;
}
