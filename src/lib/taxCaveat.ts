import type { TaxTracker } from "./moneyTypes.ts";
import { fmtK } from "./moneyFormat.ts";

/** The cushion counts withholding on a bonus that has not been paid. Say how much, and where each test stands without it. */
export function bonusCaveat(t: TaxTracker): string | null {
  const s = t.actions.stubs.wade;
  const fed = s?.bonus_fed ?? 0, ca = s?.bonus_ca ?? 0;
  if (fed <= 0 && ca <= 0) return null;
  const without = (name: string, cushion: number) => (cushion < 0 ? `${name} would be short ${fmtK(-cushion)}` : `${name} would still clear by ${fmtK(cushion)}`);
  return `This counts about ${fmtK(fed)} federal and ${fmtK(ca)} California withheld from the December bonus, which no pay stub here shows yet (the rates match past December bonus stubs). Without it, ${without("federal", t.fed.cushion - fed)} and ${without("California", t.ca.cushion - ca)}. The bonus pay stub replaces this assumption.`;
}

/** The one line on top of Plan > Tax: is anything owed before April. */
export function taxStatus(t: TaxTracker): { ok: boolean; title: string; detail: string } {
  const short = ([["federal", t.fed.cushion], ["California", t.ca.cushion]] as const).filter(([, v]) => v < 0);
  if (short.length) return { ok: false, title: `Estimated payment or extra withholding needed: ${short.map(([n, v]) => `${fmtK(-v)} ${n}`).join(", ")}`, detail: "Short of the amount that avoids a penalty. What to do is under Federal and California." };
  const april = t.actions.april_balance_due > 0 ? `About ${fmtK(t.actions.april_balance_due)} due with the return in April.` : `About ${fmtK(t.actions.april_refund ?? 0)} back in April.`;
  const s = t.actions.stubs.wade, bonus = (s?.bonus_fed ?? 0) > 0 || (s?.bonus_ca ?? 0) > 0;
  return { ok: true, title: "Covered: no estimated payment needed", detail: `${april}${bonus ? " Counts withholding on the December bonus, not on a pay stub yet." : ""}` };
}
