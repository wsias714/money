// Back from another tab returns to the screen as it was: search, rows, drill page and scroll. Every figure here is made up.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { build, preview } from "vite";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "money-back-")), outDir = path.join(tmp, "dist");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await build({ logLevel: "error", build: { outDir } });
const server = await preview({ logLevel: "error", build: { outDir }, preview: { port: 0 } });
const url = `http://localhost:${server.httpServer.address().port}/`;
const chrome = spawn("chromium", ["--headless=new", "--no-sandbox", "--remote-debugging-port=0", `--user-data-dir=${tmp}/prof`,
  "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost", "about:blank"], { stdio: "ignore" });
let failed = 0;
try {
  const portFile = `${tmp}/prof/DevToolsActivePort`;
  for (let i = 0; i < 100 && !fs.existsSync(portFile); i++) await sleep(100);
  const tabs = await (await fetch(`http://localhost:${fs.readFileSync(portFile, "utf8").split("\n")[0]}/json`)).json();
  const ws = new WebSocket(tabs.find((t) => t.type === "page").webSocketDebuggerUrl);
  await new Promise((r) => { ws.onopen = r; });
  let id = 0;
  const waiting = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); waiting.get(d.id)?.(d); };
  const send = (method, params = {}) => new Promise((res) => { waiting.set(++id, res); ws.send(JSON.stringify({ id, method, params })); });
  const ev = async (expression) => (await send("Runtime.evaluate", { expression, returnByValue: true })).result?.result?.value;
  const act = async (expression) => { await ev(expression); await sleep(500); };
  const tap = (selector, text = "") => act(`[...document.querySelectorAll(${JSON.stringify(selector)})].find((e) => e.textContent.includes(${JSON.stringify(text)})).click()`);
  const check = (what, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) failed++; console.log(`${ok ? "ok  " : "FAIL"} ${what}${ok ? "" : `: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`}`); };

  const charges = Array.from({ length: 150 }, (_, i) => ({ i: `c${i}`, d: `2026-0${8 - Math.floor(i / 30)}-${String(28 - (i % 28)).padStart(2, "0")}`, a: 10 + i, v: "ZZ MARKET", k: "food", c: "Groceries", b: "Personal" }));
  const money = { v: 1, built_at: new Date().toISOString(), data_through: "2026-09-30", plan: { version: 1, items: [] }, forecast: { months: [] }, year: {}, trends: [], bills: [], insights: [], top_line: {},
    spend: { lines: [{ key: "food", name: "Groceries", layer: "need", kind: "habit", n12: 1200, n3: 100, n30: 100, usual30: 100 }], charges, merchants: [] } };
  const snapshot = { schema: 1, today: {}, deck: {}, week: {}, twm: {}, threads: {}, money: { available: true, recent: [], choices: { Personal: ["Groceries"] } } };
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await send("Page.navigate", { url });
  await sleep(1000);
  await ev(`for (const [k, v] of Object.entries(${JSON.stringify({ "bm-dbx-appkey": "test", "bm-dbx-tokens": '{"refresh":"x"}', "bm-money-tab": "activity", "bm-money": JSON.stringify(money), "bm-snapshot": JSON.stringify(snapshot) })})) localStorage.setItem(k, v)`);
  await send("Page.navigate", { url });
  await sleep(2000);

  const activity = () => ev(`[document.querySelector("input.search")?.value ?? null, document.querySelectorAll(".hs-rec").length, Math.round(scrollY)]`);
  const page = () => ev(`[document.querySelector(".mo-pagehead h2")?.textContent ?? null, !!document.querySelector(".chargeedit"), Math.round(scrollY)]`);
  const back = () => act("history.back()");
  const search = () => tap('button[aria-label="Search every charge"]');
  const openVendor = async () => { await tap("button.money-head", "$110.00"); await tap(".sheet button", "All charges at"); };

  await search();
  await act(`const i = document.querySelector("input.search"); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(i, "zz"); i.dispatchEvent(new Event("input", { bubbles: true }))`);
  await tap("button", "Show more");
  await act("scrollTo(0, 3000)");
  const left = await activity();
  check("the search is set up", left, ["zz", 150, 3000]);

  await openVendor();
  check("on the vendor page", (await page()).slice(0, 2), ["ZZ MARKET", false]);
  await back();
  check("Back from the vendor page: search, rows and scroll", await activity(), left);

  await openVendor();
  await tap("button.mo-row.tap");
  await act("scrollTo(0, 200)");
  const drilled = await page();
  check("on a charge page under the vendor page", drilled.slice(0, 2), ["ZZ MARKET", true]);
  await search();
  await back();
  check("Back from search: the same charge page and scroll", await page(), drilled);
  await back();
  check("Back again: the vendor page", (await page()).slice(0, 2), ["ZZ MARKET", false]);
  await back();
  check("and again: the first search, rows and scroll", await activity(), left);
  ws.close();
} finally {
  chrome.kill();
  await new Promise((r) => chrome.once("exit", r));
  server.httpServer.close();
  fs.rmSync(tmp, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);
