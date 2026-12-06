// usage: node tools/shoot-mock.mjs <outdir> <abs path to design/money-app-prototype.html>   (the mock uses invented data)
import { spawn } from "node:child_process"; import fs from "node:fs";
const out=process.argv[2]; fs.mkdirSync(out,{recursive:true});
const chrome=spawn("chromium",["--headless=new","--no-sandbox","--remote-debugging-port=9361","--user-data-dir="+out+"/prof","--window-size=390,844","about:blank"],{stdio:"ignore"});
const sleep=ms=>new Promise(r=>setTimeout(r,ms)); let tabs; for(let i=0;i<60;i++){try{tabs=await(await fetch("http://localhost:9361/json")).json();break}catch{await sleep(250)}}
const ws=new WebSocket(tabs.find(t=>t.type==="page").webSocketDebuggerUrl); await new Promise(r=>ws.onopen=r);
let id=0; const pend=new Map(); ws.onmessage=m=>{const d=JSON.parse(m.data); if(d.id&&pend.has(d.id)){pend.get(d.id)(d);pend.delete(d.id)}};
const send=(method,params={})=>new Promise(res=>{const i=++id;pend.set(i,res);ws.send(JSON.stringify({id:i,method,params}))});
const ev=async e=>(await send("Runtime.evaluate",{expression:e,awaitPromise:true,returnByValue:true})).result?.result?.value;
const full=async n=>{const m=await send("Page.getLayoutMetrics");const h=Math.min(Math.ceil(m.result.cssContentSize.height),5000);const r=await send("Page.captureScreenshot",{format:"png",captureBeyondViewport:true,clip:{x:0,y:0,width:390,height:h,scale:1}});fs.writeFileSync(`${out}/${n}.png`,Buffer.from(r.result.data,"base64"));};
await send("Page.enable");await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride",{width:390,height:844,deviceScaleFactor:1,mobile:true});
await send("Page.navigate",{url:"file://"+process.argv[3]});await sleep(2500);
for(const k of ["home","spend","invest","fc","activity"]){await ev(`document.querySelector('[data-tab="${k}"]').click()`);await sleep(900);await full(k);}
chrome.kill();process.exit(0);
