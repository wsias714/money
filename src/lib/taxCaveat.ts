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
