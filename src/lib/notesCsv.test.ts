import test from "node:test";
import assert from "node:assert/strict";
import { notesCsv } from "./notesCsv.ts";

const n = (o: Partial<Parameters<typeof notesCsv>[0][number]>) => ({ id: "a", nkind: "donation", bucket: "Personal", date: "2026-12-06", text: "", amount: null, miles: null, photos: 0, ...o });

test("the CSV is the year's notes, oldest first, quoted where needed, and never starts a cell with a formula character", () => {
  const csv = notesCsv([n({ id: "b", date: "2026-12-06", amount: 240, text: 'Goodwill, "clothes"', photos: 1 }), n({ id: "a", date: "2026-03-01", nkind: "mileage", bucket: "AWT", miles: 12.5, text: "=cmd" }), n({ date: "2025-12-31" })], "2026");
  assert.equal(csv, 'Date,Kind,Bucket,Amount,Miles,Note,Photos\r\n2026-03-01,mileage,AWT,,12.5,"\'=cmd",0\r\n2026-12-06,donation,Personal,240,,"Goodwill, ""clothes""",1\r\n');
});

test("last year's notes stay downloadable after the new year", async () => {
  const { noteYears } = await import("./notesCsv.ts");
  const n = (date: string) => ({ id: date, nkind: "note", bucket: "AWT", date, text: "x", amount: null, miles: null, photos: 0 });
  assert.deepEqual(noteYears([n("2026-12-30"), n("2027-01-03"), n("2026-02-01"), n("2025-05-05")]), ["2027", "2026"]);
  assert.deepEqual(noteYears([]), []);
});

test("a figure that cannot be read stops the note instead of being dropped", async () => {
  const { noteProblem } = await import("./notesCsv.ts");
  assert.match(noteProblem("2026-12-22", { amount: "45.0o" }, null), /amount must be a number/);
  assert.match(noteProblem("2026-12-22", { miles: "12 mi" }, null), /Miles must be a number/);
  assert.match(noteProblem("", { amount: "" }, null), /Pick a date/);
  assert.equal(noteProblem("2026-12-22", { amount: "" }, null), "");
  assert.equal(noteProblem("2026-12-22", { miles: "12.5" }, 12.5), "");
});
