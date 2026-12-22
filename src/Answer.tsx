import { useState } from "react";
import { isWaiting, pruneSent } from "./lib/inbox.ts";
import type { Payload, Sent } from "./lib/inbox.ts";

/** Send one payload; resolves to "" on success or a readable message. */
export type Sender = (p: Payload) => Promise<string>;

const SENT_KEY = "bm-sent";
const loadSent = (): Sent => {
  try { return pruneSent(JSON.parse(localStorage.getItem(SENT_KEY) || "{}") as Sent); } catch { return {}; }
};
const saveSent = (s: Sent) => { try { localStorage.setItem(SENT_KEY, JSON.stringify(s)); } catch { /* per-viewer convenience only */ } };

/** Answers sent from this phone and not yet seen in a snapshot. */
export function useSent() {
  const [sent, setSent] = useState<Sent>(loadSent);
  const mark = (key: string) => setSent((s) => { const n = { ...s, [key]: Date.now() }; saveSent(n); return n; });
  return { waiting: (key: string) => isWaiting(sent, key), mark };
}
