/** What a Review warning asks, by the desk's kind. "No" keeps the card and leaves `note` on the charge; `then` says what is left to do. */
export interface Ask { q: string; yes: string; no: string; note: string; then: string }
export const ASK: Record<string, Ask | undefined> = {
  duplicate: { q: "Same charge twice?", yes: "Both are mine", no: "Dispute it", note: "To dispute: charged twice", then: "To dispute with the card company. Noted on the charge." },
  price_up: { q: "Up from its usual. Keep it?", yes: "Keep", no: "Plan to cancel", note: "To cancel: price went up", then: "To cancel. Noted on the charge." },
  fee: { q: "A fee. Was it expected?", yes: "Expected", no: "Get it back", note: "Ask for a refund of this fee", then: "Ask for a refund. Noted on the charge." },
};

/** The charge's note with this one added; a note already there is kept. */
export const followNote = (had: string | undefined, add: string): string =>
  !had ? add : had.includes(add) ? had : `${had}; ${add}`.slice(0, 200);

const KEY = "bm-money-follow";
/** Cards this phone has said "no" to, so they read as waiting until marked done. */
export const loadFollow = (): string[] => {
  try { const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]"); return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []; } catch { return []; }
};
export const saveFollow = (key: string): void => {
  try { localStorage.setItem(KEY, JSON.stringify([...new Set([...loadFollow(), key])].slice(-100))); } catch { /* lasts this visit */ }
};
