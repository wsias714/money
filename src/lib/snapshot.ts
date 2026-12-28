/* The snapshot Bench writes (src/mirror.py, schema 1): this app reads only its `money` section.
   Kept free of browser imports so it runs under `node --test`. */
import type { Owed } from "./owed.ts";

export interface Money {
  available: boolean; data_through?: string; file_problem?: string;
  today?: { kind: string; label: string; date: string; merchant: string; amount: number | null; bucket: string; category?: string; sub_category?: string; usual: number | null; first_seen: string; id?: string; looks?: string /* the category the daily pass thinks fits, where it differs */ }[];
  /** Row ids Wade marked as a bill, with how often it repeats. */
  bill_flags?: Record<string, string>;
  /** Money owed back on a charge; absent until the desk can track it. */
  owed?: Owed[];
  normal_merchants?: string[];
  week?: { bucket: string; category: string; this_week: number | null; usual: number | null; ratio: number | null }[];
  recent?: { id: string; date: string; merchant: string; amount: number | null; bucket: string; category: string }[];
  choices?: Record<string, string[]> | null;
  edits?: { at: string; id: string; date: string; merchant: string; amount: number | null; from: string; to: string; undo: boolean; ok: boolean; rule?: boolean }[];
  /** Bench's open projects the phone may link a row to: a suggestion (vendor rule or the daily Haiku) per unlinked row, the rows linked, and each project's spend so far. */
  links?: { targets: { key: string; label: string; own?: boolean }[]; suggested: Record<string, string>; linked: Record<string, string>; spent: { key: string; label: string; amount: number | null; n: number; rows?: { date: string; merchant: string; amount: number | null }[] }[]; notes?: Record<string, string> };
}
export interface Snapshot {
  schema: number;
  today: unknown; deck: unknown; week: unknown; twm: unknown; threads: unknown;
  money?: Money;
  inbox?: { accepts?: string[]; applied?: string[]; dropped?: string[] };   // the kinds this desk can apply; the edits it took and refused, by id
}

export const SUPPORTED_SCHEMA = 1;

/** Parse and check a snapshot. Throws a readable error rather than rendering a half-shape. */
export function parseSnapshot(text: string): Snapshot {
  const s = JSON.parse(text) as Partial<Snapshot>;
  if (!s || typeof s !== "object" || typeof s.schema !== "number") throw new Error("snapshot.json has no schema field");
  if (s.schema > SUPPORTED_SCHEMA) throw new Error(`snapshot schema ${s.schema} is newer than this app (${SUPPORTED_SCHEMA}); reload to update`);
  if (!s.today || !s.deck || !s.week || !s.twm || !s.threads) throw new Error("snapshot.json is missing a section");
  return s as Snapshot;
}
