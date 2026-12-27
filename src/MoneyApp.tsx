/* The Money app: its own installable app (own name, icon and home-screen entry), a standalone app.
   It reads the same two files from the same private Dropbox app folder (money.json for the screens, snapshot.json
   for the Activity list) and writes only under /inbox/. Same Dropbox login as the desk apps when opened in
   one browser; a home-screen app on iPhone keeps its own storage, so it signs in once with a pasted code. */
import { useCallback, useEffect, useRef, useState } from "react";
import { SNAPSHOT_PATH } from "./config.ts";
import { resetApp } from "./Boundary.tsx";
import {
  describeError, dropboxRemote, finishAuthWithCode, getAppKey, isConnected, setAppKey, signOut, startAuth,
} from "./lib/dropbox.ts";
import { loadCached, saveCached } from "./lib/store.ts";
import { parseSnapshot } from "./lib/snapshot.ts";
import type { Snapshot } from "./lib/snapshot.ts";
import { useMoneyData } from "./lib/useMoneyData.ts";
import type { MoneyData } from "./lib/useMoneyData.ts";
import { sendNote, sendTaxDoc } from "./lib/sendAnswer.ts";
import { flush, sendHeld, settleOutbox, unsentCount } from "./outboxStore.ts";
import { openFeedback } from "./feedback.ts";
import { MoneyScreens } from "./Money.tsx";
import { Sheet, Title } from "./Chrome.tsx";
import MoneyAssumptions from "./MoneyAssumptions.tsx";

const readCached = (): Snapshot | null => {
  const t = loadCached();
  if (!t) return null;
  try { return parseSnapshot(t); } catch { return null; }
};

/** Connect Dropbox by code: open Dropbox, allow, copy the code, paste it here. Needs no registered redirect page. */
function Connect({ onDone }: { onDone: () => void }) {
  const [key, setKey] = useState(getAppKey());
  const [url, setUrl] = useState("");
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState("");
  const getLink = async () => {
    setAppKey(key);
    try { setUrl(await startAuth()); setMsg(""); } catch (e) { setMsg(describeError(e)); }
  };
  const finish = async () => {
    try { await finishAuthWithCode(code); setMsg("Connected."); onDone(); } catch (e) { setMsg(describeError(e)); }
  };
  return <div className="mn-connect">
    {!getAppKey() || key !== getAppKey() ? <label className="field">Dropbox app key
      <input value={key} onChange={(e) => setKey(e.target.value)} autoCapitalize="off" autoCorrect="off" spellCheck={false} placeholder="from the Dropbox app console" />
    </label> : null}
    <ol className="mn-steps">
      <li><button className="primary" disabled={!key.trim()} onClick={() => void getLink()}>1. Get the Dropbox link</button>
        {url && <p className="note"><a href={url} target="_blank" rel="noreferrer">Open Dropbox, tap Allow, then copy the code it shows</a></p>}</li>
      <li><input value={code} onChange={(e) => setCode(e.target.value)} placeholder="2. Paste the code here" autoCapitalize="off" autoCorrect="off" spellCheck={false} /></li>
      <li><button className="primary" disabled={!code.trim()} onClick={() => void finish()}>3. Connect</button></li>
    </ol>
    {msg && <p className="note" role="status">{msg}</p>}
  </div>;
}

function Settings({ d, onClose, onChange, onForget }: { d: MoneyData; onClose: () => void; onChange: () => void; onForget: () => void }) {
  const [msg, setMsg] = useState("");
  const connected = isConnected();
  const [again, setAgain] = useState(false);
  const forget = async () => {
    const waiting = unsentCount();
    if (waiting && !window.confirm(`${waiting} change${waiting === 1 ? " has" : "s have"} not been sent and will be erased. Sign out anyway?`)) return;
    setMsg("Signing out…");
    await signOut();
    onForget();
  };
  return <Sheet title="Settings" onClose={onClose}>
      {connected && <MoneyAssumptions d={d} />}
      <button className="primary" onClick={openFeedback}>Send feedback</button>
      <p className="note">This app reads two files the desk writes to your private Dropbox app folder: the Money figures and the recent activity. It can send plan edits and recategorizations as new files in that folder's inbox; the desk checks and applies them (within about 15 minutes). It can't change anything else.</p>
      <p className="note" role="status">Dropbox: {connected ? "connected on this device." : "not connected."}</p>
      {connected && <button onClick={() => setAgain(!again)}>{again ? "Cancel" : "Log in to Dropbox again"}</button>}
      {(!connected || again) && <Connect onDone={() => { setAgain(false); onChange(); onClose(); }} />}
      {connected && <button className="danger" onClick={() => void forget()}>Sign out / forget this device</button>}
      {msg && <p className="note">{msg}</p>}
      <p className="note">build {__BUILD__}</p>
      <button onClick={() => void resetApp()}>Reset app (keeps Dropbox login)</button>
      <button onClick={onClose}>Close</button>
  </Sheet>;
}

export default function MoneyApp() {
  const [connected, setConnected] = useState(isConnected());
  const [snap, setSnap] = useState<Snapshot | null>(readCached);
  const [sheet, setSheet] = useState(false);
  const d = useMoneyData(connected);
  const hiddenAt = useRef(0);

  const loadSnap = useCallback(async () => {
    if (!isConnected()) return;
    try {
      const f = await dropboxRemote().read(SNAPSHOT_PATH);
      if (!f) return;
      const parsed = parseSnapshot(f.text);
      saveCached(f.text);
      setSnap(parsed);
    } catch {
      /* the Money screens report an expired login or a network failure; Activity just keeps its cached copy */
    }
  }, []);

  useEffect(() => { void loadSnap(); }, [loadSnap, connected]);
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === "hidden") { hiddenAt.current = Date.now(); return; }
      // back after a minute or more: refresh (a reload never touches edits that are waiting to be sent)
      if (Date.now() - hiddenAt.current > 60_000) { void d.reload(); void loadSnap(); }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [loadSnap, d.reload]);

  useEffect(() => { settleOutbox(snap?.inbox); }, [snap]);
  useEffect(() => {   // whatever is still only here goes as soon as it can
    const go = () => { if (document.visibilityState !== "hidden") void flush(); };
    go();
    window.addEventListener("online", go);
    document.addEventListener("visibilitychange", go);
    const every = window.setInterval(go, 30_000);
    return () => { window.removeEventListener("online", go); document.removeEventListener("visibilitychange", go); window.clearInterval(every); };
  }, [connected]);

  const refresh = () => { void flush(); void d.reload(); void loadSnap(); };

  return <div className="app money-app">
    {connected
      ? <MoneyScreens d={d} data={snap?.money} canTick={!!snap?.inbox?.accepts?.includes("money_step")} send={sendHeld} sendNote={sendNote} sendDoc={sendTaxDoc} can={connected} onRefresh={refresh} onSettings={() => setSheet(true)} />
      : <><Title title="Money" /><div className="screen"><div className="card p mn-welcome">
        <div className="t">Connect to see your money</div>
        <p className="meta">One step, once on this device. The figures live in your private Dropbox app folder; nothing is stored anywhere else.</p>
        <Connect onDone={() => setConnected(isConnected())} />
      </div></div></>}
    {sheet && <Settings d={d} onClose={() => setSheet(false)} onChange={() => setConnected(isConnected())}
      onForget={() => window.location.reload()} />}
  </div>;
}
