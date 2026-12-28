/** A bill said to be cancelled, shown at once: the phone moves it to the stopped list until the desk's file says the same. No DOM. */
import type { OutItem } from "./outbox.ts";
import type { MoneyFile, RecurringBill } from "./moneyTypes.ts";
import { localDay } from "./moneyFormat.ts";

/** The same bill: its name, at about the same price (another price from the same payee is another bill; the desk's rule). */
const same = (b: RecurringBill, name: string, amount: number) => b.name === name && Math.max(b.amount, amount) <= 1.25 * Math.min(b.amount, amount);

export function withBillStops(m: MoneyFile, items: OutItem[]): MoneyFile {
  let live = m.recurring ?? [], stopped = m.recurring_stopped ?? [], changed = false;
  for (const { p, failed } of items) {
    if (p.kind !== "money_bill_stop" || failed) continue;
    const day = localDay(new Date(p.created));
    if (p.stopped) {
      // one the desk shows as charging again after he said so stays listed until he says it again
      const gone = live.filter((b) => same(b, p.name, p.amount) && (!b.after_cancel || b.last <= day));
      if (!gone.length) continue;
      live = live.filter((b) => !gone.includes(b));
      stopped = [...stopped, ...gone.map((b) => ({ ...b, cancelled: day, after_cancel: undefined }))];
    } else {
      const back = stopped.filter((b) => b.cancelled && same(b, p.name, p.amount));
      const marked = live.some((b) => b.after_cancel && same(b, p.name, p.amount));
      if (!back.length && !marked) continue;
      stopped = stopped.filter((b) => !back.includes(b));
      live = [...live.map((b) => (same(b, p.name, p.amount) ? { ...b, after_cancel: undefined } : b)), ...back.map((b) => ({ ...b, cancelled: undefined }))];
    }
    changed = true;
  }
  return changed ? { ...m, recurring: live, recurring_stopped: stopped } : m;
}
