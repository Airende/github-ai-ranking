import { spawn } from "node:child_process";
const CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const PORT=9351, SERVER="http://127.0.0.1:8000", BASE=SERVER+"/";
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const chrome=spawn(CHROME,["--headless=new","--no-sandbox","--disable-gpu",`--remote-debugging-port=${PORT}`,"--user-data-dir=/tmp/aihn-ui21-profile","--window-size=1440,1000","about:blank"],{stdio:"ignore"});
let wsUrl=null;
for(let i=0;i<50&&!wsUrl;i++){try{const l=await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();const p=l.find(t=>t.type==="page");if(p)wsUrl=p.webSocketDebuggerUrl;}catch(e){} if(!wsUrl) await sleep(150);}
const ws=new WebSocket(wsUrl); await new Promise((res,rej)=>{ws.onopen=res;ws.onerror=rej;});
let seq=0; const pending=new Map();
const errors=[];
ws.onmessage=(ev)=>{const m=JSON.parse(ev.data);
  if(m.method==="Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);
  if(m.method==="Runtime.consoleAPICalled" && m.params.type==="error") errors.push(m.params.args.map(a=>a.value||a.description||"").join(" "));
  if(m.id&&pending.has(m.id)){const p=pending.get(m.id);pending.delete(m.id); m.error?p.reject(new Error(m.error.message)):p.resolve(m.result);}};
function send(method,params={}){const id=++seq; ws.send(JSON.stringify({id,method,params})); return new Promise((resolve,reject)=>{const t=setTimeout(()=>{pending.delete(id);reject(new Error("timeout "+method));},10000); pending.set(id,{resolve:(v)=>{clearTimeout(t);resolve(v);},reject:(e)=>{clearTimeout(t);reject(e);}});});}
async function ev(expr){const r=await send("Runtime.evaluate",{expression:expr,returnByValue:true,awaitPromise:true}); if(r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text); return r.result.value;}
async function click(sel){ await ev(`(()=>{const el=document.querySelector(${JSON.stringify(sel)}); if(!el) throw new Error("element not found: " + ${JSON.stringify(sel)}); el.click(); return 1})()`); }
async function waitFor(expr,ms=8000){const t=Date.now(); while(Date.now()-t<ms){ try{ if(await ev(expr)) return true; }catch(e){} await sleep(120);} return false;}
let fail=0;
function ok(cond,msg,extra){ if(cond) console.log("  PASS",msg); else { fail++; console.log("  FAIL",msg,extra===undefined?"":JSON.stringify(extra)); } }

await send("Page.enable"); await send("Runtime.enable");
const payload = await (await fetch(SERVER + "/api/ranking")).json();
const LIB = Object.keys(payload.projects).length;
await send("Page.navigate",{url:BASE});
await waitFor(`document.querySelector('.demo-chip')?.textContent.trim()==='实时数据'`, 8000);
await sleep(400);
console.log("[1] 基础加载");
let m=await ev(`({tabs: document.querySelectorAll('#boardRail .board-tab').length, cards: document.querySelectorAll('#rankList .card').length, libVisible: !document.querySelector('#libToggle').hidden, brief: document.querySelector('#briefBar').hidden ? '' : document.querySelector('#briefBar').innerText.replace(/\\s+/g,' ')})`);
ok(m.tabs===13,"13 个榜单标签",m.tabs);
ok(m.cards===20,"日榜 20 张卡片",m.cards);
ok(m.libVisible===true,"「全库搜索」按钮可见");
ok(m.brief.includes("新上榜") || m.brief.includes("首次收录快照"),"变化播报条显示本榜变化信息",m.brief);

console.log("[2] 全库搜索");
await click("#libToggle"); await sleep(500);
m=await ev(`({title: document.querySelector('#listTitle').textContent, meta: document.querySelector('#listMeta').textContent, cards: document.querySelectorAll('#rankList .card').length, first: document.querySelector('#rankList .repo-name')?.textContent, label: document.querySelector('#rankList .stat-label')?.textContent, delta: document.querySelectorAll('#rankList .delta').length, newHidden: document.querySelector('#newOnly').closest('.toggle').hidden})`);
ok(m.title===`全库搜索 · ${LIB} 个 AI 项目`,"标题切到全库搜索（数量与接口一致）",m.title);
ok(m.cards===100,"首屏最多渲染 100 条",m.cards);
ok(m.label==="近 7 天新增","全库卡片指标为「近 7 天新增」",m.label);
ok(m.delta===0,"全库搜索不显示升降标记",m.delta);
ok(m.newHidden===true,"全库搜索隐藏「仅看本榜新上榜」");
await ev(`(()=>{const i=document.querySelector('#searchInput'); i.value='ai'; i.dispatchEvent(new Event('input',{bubbles:true}));})()`);
await sleep(500);
m=await ev(`({meta: document.querySelector('#listMeta').textContent, cards: document.querySelectorAll('#rankList .card').length, title: document.querySelector('#listTitle').textContent})`);
ok(m.cards>0 && m.cards<=100 && m.meta.includes("匹配"),"全库内搜索「ai」有结果且显示匹配数",m);
await ev(`(()=>{const i=document.querySelector('#searchInput'); i.value=''; i.dispatchEvent(new Event('input',{bubbles:true}));})()`);
await sleep(300);
await click("#libToggle"); await sleep(400);
m=await ev(`({title: document.querySelector('#listTitle').textContent, cards: document.querySelectorAll('#rankList .card').length})`);
ok(m.title==="日榜 · Top 20" && m.cards===20,"关闭全库搜索回到日榜",m);

console.log("[3] 新星榜标签存在 + 随机逛逛");
await ev(`document.querySelector('.board-tab[data-board="newstar"]').click()`); await sleep(500);
m=await ev(`({title: document.querySelector('#listTitle').textContent, hash: location.hash, empty: !document.querySelector('#emptyState').hidden})`);
ok(m.hash==="#board=newstar","URL hash 记住当前榜单 #board=newstar",m.hash);
ok(m.title.includes("新星榜"),"切到新星榜",m.title);
await ev(`document.querySelector('.board-tab[data-board="daily"]').click()`); await sleep(400);
await click("#randomBtn"); await sleep(400);
m=await ev(`({open: !document.querySelector('#randomModal').hidden, title: document.querySelector('#randomTitle')?.innerText, acts: [...document.querySelectorAll('#randomBody [data-modal-act]')].map(e=>e.getAttribute('data-modal-act'))})`);
ok(m.open && m.title && m.acts.includes("random-again"),"随机逛逛弹层打开且有项目与「换一个」",m);
let first=m.title;
await ev(`document.querySelector('#randomBody [data-modal-act="random-again"]').click()`); await sleep(400);
m=await ev(`({title: document.querySelector('#randomTitle')?.innerText, open: !document.querySelector('#randomModal').hidden})`);
ok(m.open && m.title && m.title!==first,"「换一个」换到不同项目",{first, now:m.title});
await ev(`document.querySelector('#randomModal .modal-close').click()`); await sleep(250);
ok(await ev(`document.querySelector('#randomModal').hidden===true`),"关闭随机弹层");

console.log("[4] 分类纠错已移除");
ok(await ev(`!document.querySelector('#catModal') && document.querySelectorAll('.cat-fix-btn').length===0`),"页面不再有分类纠错入口与弹层");

console.log("[5] URL 深链刷新保留榜单");
await ev(`document.querySelector('.board-tab[data-board="rag"]').click()`); await sleep(400);
ok(await ev(`location.hash==="#board=rag"`),"切到 RAG 榜后 hash 为 #board=rag");
await send("Page.navigate",{url:BASE+"#board=rag"});
await waitFor(`document.querySelector('.demo-chip')?.textContent.trim()==='实时数据'`, 8000);
await sleep(400);
m=await ev(`({active: document.querySelector('#boardRail .board-tab.is-active')?.textContent, title: document.querySelector('#listTitle').textContent, hash: location.hash})`);
ok(m.active==="知识库/RAG" && m.title.startsWith("知识库 / RAG"),"刷新带 #board=rag 仍停留在 RAG 榜",m);

console.log("[6] 控制台错误");
ok(errors.length===0,"无 JS 控制台错误",errors.slice(0,3));
ws.close(); chrome.kill("SIGTERM");
console.log(fail?`FAILURES ${fail}`:"ALL NEWUI OK");
process.exit(fail?1:0);
