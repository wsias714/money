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

/** The years that have notes, newest first, at most two: last year's pack is still needed when the return is prepared the next spring. */
export const noteYears = (items: NoteItem[]): string[] => [...new Set(items.map((n) => n.date.slice(0, 4)))].sort().reverse().slice(0, 2);

/** "" when the note can go; else what to fix. A figure that cannot be read is never dropped from the note without a word. */
export function noteProblem(date: string, typed: { amount?: string; miles?: string }, read: number | null): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return "Pick a date.";
  const miles = typed.miles != null, text = (typed.miles ?? typed.amount ?? "").trim();
  if (text && read == null) return miles ? "Miles must be a number, like 12.5." : "The amount must be a number, like 45.00.";
  if (miles && read != null && read > 5000) return "Miles can be at most 5,000 on one note.";
  return "";
}
