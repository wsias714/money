// usage: MONEY_JSON=/path/to/money.json node tools/shoot-built.mjs <outdir>   (needs `npx vite preview --port 4181`; output holds real figures: keep it in .local/)
import { spawn } from "node:child_process"; import fs from "node:fs";
const out=process.argv[2]; fs.mkdirSync(out,{recursive:true});
const chrome=spawn("chromium",["--headless=new","--no-sandbox","--remote-debugging-port=9362","--user-data-dir="+out+"/prof","--window-size=390,844","about:blank"],{stdio:"ignore"});
const sleep=ms=>new Promise(r=>setTimeout(r,ms)); let tabs; for(let i=0;i<60;i++){try{tabs=await(await fetch("http://localhost:9362/json")).json();break}catch{await sleep(250)}}
const ws=new WebSocket(tabs.find(t=>t.type==="page").webSocketDebuggerUrl); await new Promise(r=>ws.onopen=r);
let id=0; const pend=new Map(); ws.onmessage=m=>{const d=JSON.parse(m.data); if(d.id&&pend.has(d.id)){pend.get(d.id)(d);pend.delete(d.id)}};
const send=(method,params={})=>new Promise(res=>{const i=++id;pend.set(i,res);ws.send(JSON.stringify({id:i,method,params}))});
const ev=async e=>(await send("Runtime.evaluate",{expression:e,awaitPromise:true,returnByValue:true})).result?.result?.value;
const full=async n=>{const m=await send("Page.getLayoutMetrics");const h=Math.min(Math.ceil(m.result.cssContentSize.height),5000);const r=await send("Page.captureScreenshot",{format:"png",captureBeyondViewport:true,clip:{x:0,y:0,width:390,height:h,scale:1}});fs.writeFileSync(`${out}/${n}.png`,Buffer.from(r.result.data,"base64"));};
await send("Page.enable");await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride",{width:390,height:844,deviceScaleFactor:1,mobile:true});
const money=fs.readFileSync(process.env.MONEY_JSON,"utf8");
await send("Page.navigate",{url:"http://localhost:4181/"});await sleep(1500);
await ev(`localStorage.setItem('bm-dbx-appkey','test');localStorage.setItem('bm-dbx-tokens',JSON.stringify({refresh:'x'}));localStorage.setItem('bm-money',${JSON.stringify(money)});1`);
await send("Page.navigate",{url:"http://localhost:4181/"});await sleep(3000);
const labels=await ev("[...document.querySelectorAll('nav.tabbar button')].map(b=>b.textContent.trim())");console.log(JSON.stringify(labels));
await full("0-first");
for(const l of labels){await ev(`[...document.querySelectorAll('nav.tabbar button')].find(b=>b.textContent.trim()==='${l}').click();1`);await sleep(900);await full(l.toLowerCase());}
chrome.kill();process.exit(0);
