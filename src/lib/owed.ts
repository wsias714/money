/* Money owed back: a charge waiting for a refund, reimbursement or insurance payment. The desk matches the deposit. */
export interface Owed { id: string; what: string; amount: number; by: string; date: string; merchant: string; got: string; from: string }

export const WHATS = ["refund", "reimbursement", "insurance"] as const;
export type OwedWhat = (typeof WHATS)[number];
/** How long it may take, one tap. */
export const WAITS: [number, string][] = [[14, "2 weeks"], [30, "1 month"], [60, "2 months"]];
export const inDays = (today: string, n: number): string => {
  const d = new Date(`${today}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

export const isLate = (o: Owed, today: string): boolean => !o.got && o.by < today;

/** What Home shows: late first, then waiting by date, then what arrived in the last two weeks. */
export function owedList(owed: Owed[], today: string): Owed[] {
  const rank = (o: Owed) => (o.got ? 2 : isLate(o, today) ? 0 : 1);
  return owed.filter((o) => !o.got || o.got >= inDays(today, -14))
    .sort((a, b) => rank(a) - rank(b) || (a.got ? b.got.localeCompare(a.got) : a.by.localeCompare(b.by)));
}
