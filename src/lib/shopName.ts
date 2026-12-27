/** A store's name for the screen, from the bank's text. Display only: matching, rules and grouping still use the bank text, and the
 *  charge's own page shows it. `via` is who took the payment for the store. No DOM, so node can test it. */
export interface Shop { name: string; via?: string }

const VIA: [RegExp, string][] = [
  [/^klarna\s*\*\s*/i, "Klarna"], [/^sp\+aff\s*\*\s*/i, "Affirm"], [/^affirm\s*\*\s*/i, "Affirm"], [/^afterpay\s*\*?\s*/i, "Afterpay"],
  [/^(?:paypal|pp)\s*\*\s*/i, "PayPal"], [/^etsy(?:\.com)?\s*\*\s*/i, "Etsy"],
];
const PROCESSOR = /^(?:sq|tst|sp|py|ckp|dd|dnh|wpy|sumup|clr)\s*\*\s*|^sp\s+(?=\S)/i;   // a card reader's or a shop system's prefix says nothing

/** A reference number: a long word with digits in it. */
const isRef = (w: string) => w.length >= 5 && /\d/.test(w) && /^[#a-z0-9-]+$/i.test(w);

export function shopName(raw: string): Shop {
  let s = (raw ?? "").trim().replace(/^(?:checkcard|purchase)[,\s]+(?=\S)/i, ""), via: string | undefined;
  const zelle = /^zelle (?:recurring )?(?:payment )?(?:to|from)\b[,\s]*/i.exec(s);
  if (zelle && s.slice(zelle[0].length).trim()) { s = s.slice(zelle[0].length); via = "Zelle"; }
  for (const [re, who] of VIA) if (re.test(s)) { s = s.replace(re, ""); via = who; break; }
  s = s.replace(PROCESSOR, "");
  if (/^(?:amazon|amzn)\b/i.test(s)) return { name: "Amazon", via };
  s = s.split(/\s+(?:des|id|indn|co id):/i)[0];                 // an ACH line's codes follow the payee
  s = s.split(",")[0];                                          // the town and state follow a comma
  s = s.replace(/\*/g, " ").split(/\s+/).filter((w) => !isRef(w)).join(" ");
  s = s.replace(/\s+(?:Ca|Ny|Tx|Wa|Or|Az|Nv|Il|Ma|Pa|Ga|Fl|Oh|Nc|Nj|Va|Mn|De|Ct|Ut|Hi|x|X)$/, "").trim();   // a trailing state or filler ("Co" stays: it is mostly Company)
  if (!s || /^(?:x\s*)+$/i.test(s)) return { name: via ?? (raw ?? "").trim(), via: undefined };   // nothing left but filler
  s = s.replace(/^[a-z]/, (c) => c.toUpperCase());
  return via && s.toLowerCase() === via.toLowerCase() ? { name: via } : { name: s, via };
}

/** "Corner Market" or "Harbor Shoes · via Klarna". */
export const shopLabel = (raw: string): string => { const s = shopName(raw); return s.via ? `${s.name} · via ${s.via}` : s.name; };
