import assert from "node:assert/strict";
import test from "node:test";
import { bonusCaveat, taxStatus } from "./taxCaveat.ts";
import type { TaxTracker } from "./moneyTypes.ts";

const t = (bonus_fed: number) => ({ fed: { cushion: 5000 }, ca: { cushion: 9000 }, actions: { stubs: { wade: { source: "stub", bonus_fed, bonus_ca: bonus_fed ? 4000 : 0 } } } }) as unknown as TaxTracker;

test("says what the cushion becomes without the unpaid bonus", () => {
  const text = bonusCaveat(t(8000)) ?? "";
  assert.match(text, /federal would be short/);
  assert.match(text, /California would still clear/);
});

test("nothing to say once the bonus is in the year to date", () => assert.equal(bonusCaveat(t(0)), null));

test("the status line says covered, or what is short", () => {
  assert.equal(taxStatus(t(8000)).ok, true);
  assert.match(taxStatus(t(8000)).detail, /December bonus/);
  const short = taxStatus({ ...t(0), ca: { cushion: -1200 } } as unknown as TaxTracker);
  assert.equal(short.ok, false);
  assert.match(short.title, /California$/);
});
