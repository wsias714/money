import type { NoteItem } from "./moneyTypes.ts";

const cell = (v: string | number | null | undefined) => {
  const s = v == null ? "" : String(v);
  return /[",\n\r]/.test(s) || /^[=+\-@]/.test(s) ? `"${s.replace(/"/g, '""').replace(/^([=+\-@])/, "'$1")}"` : s;   // a leading = + - @ is neutered so a spreadsheet never runs it
};

/** The year's filed notes as CSV for the preparer or the AWT books: one row per note, oldest first. Photos are counted, not included (they are in Dropbox). */
export function notesCsv(items: NoteItem[], year: string): string {
  const rows = items.filter((n) => n.date.startsWith(year)).sort((a, b) => (a.date + a.id).localeCompare(b.date + b.id));
  const head = ["Date", "Kind", "Bucket", "Amount", "Miles", "Note", "Photos"];
  return [head, ...rows.map((n) => [n.date, n.nkind, n.bucket, n.amount, n.miles, n.text, n.photos])].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}
