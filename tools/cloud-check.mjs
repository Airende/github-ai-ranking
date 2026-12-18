/**
 * 云端站点浏览器端到端自检（针对 Cloudflare 部署地址）。
 * 用法：CLOUD_PW='管理员密码' node tools/cloud-check.mjs
 */
import { spawn } from "node:child_process";

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const PORT = 9361;
const BASE = process.env.CLOUD_BASE || "https://github-ai-ranking.airende.workers.dev";
const PW = process.env.CLOUD_PW || "";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const chrome = spawn(CHROME, [
  "--headless=new", "--no-sandbox", "--disable-gpu",
  `--remote-debugging-port=${PORT}`,
  "--user-data-dir=/tmp/aihn-cloud-profile",
  "--window-size=1440,1000", "about:blank",
], { stdio: "ignore" });

let wsUrl = null;
for (let i = 0; i < 50 && !wsUrl; i++) {
  try {
    const l = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
    const p = l.find((t) => t.type === "page");
    if (p) wsUrl = p.webSocketDebuggerUrl;
  } catch (e) {}
  if (!wsUrl) await sleep(150);
}
const ws = new WebSocket(wsUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let seq = 0;
const pending = new Map();
const errors = [];
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
  if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errors.push(m.params.args.map((a) => a.value || a.description || "").join(" "));
  if (m.id && pending.has(m.id)) {
    const p = pending.get(m.id); pending.delete(m.id);
    m.error ? p.reject(new Error(m.error.message)) : p.resolve(m.result);
  }
};
function send(method, params = {}) {
  const id = ++seq; ws.send(JSON.stringify({ id, method, params }));
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => { pending.delete(id); reject(new Error("timeout " + method)); }, 10000);
    pending.set(id, { resolve: (v) => { clearTimeout(t); resolve(v); }, reject: (e) => { clearTimeout(t); reject(e); } });
  });
}
async function ev(expr) {
  const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
}
async function click(sel) {
  await ev(`(()=>{const el=document.querySelector(${JSON.stringify(sel)}); if(!el) throw new Error("element not found: "+${JSON.stringify(sel)}); el.click(); return 1})()`);
}
async function waitFor(expr, ms = 8000) {
  const t = Date.now();
  while (Date.now() - t < ms) {
    try { if (await ev(expr)) return true; } catch (e) {}
    await sleep(120);
  }
  return false;
}
let fail = 0;
function ok(cond, msg, extra) {
  if (cond) console.log("  PASS", msg);
  else { fail++; console.log("  FAIL", msg, extra === undefined ? "" : JSON.stringify(extra)); }
}

await send("Page.enable");
await send("Runtime.enable");
await send("Network.enable");
await send("Network.clearBrowserCookies");

await send("Page.navigate", { url: BASE + "/?cloudcheck=1" });
const loaded = await waitFor(`document.querySelector('.demo-chip')?.textContent.trim()==='云端数据' && document.querySelectorAll('#rankList .card').length===20`, 10000);
ok(loaded, "云端站点加载：云端数据标识 + 日榜 20 张卡片");

console.log("[1] 未登录状态");
let m = await ev(`({authVisible: !document.querySelector('#authBtn').hidden, authText: document.querySelector('#authBtn').innerText.trim(), refreshHidden: document.querySelector('#refreshBtn').hidden, favCount: document.querySelector('#favCount').textContent, libVisible: !document.querySelector('#libToggle').hidden, chips: document.querySelector('.demo-chip').textContent.trim()})`);
ok(m.authVisible && m.authText === "登录", "顶栏显示「登录」按钮", m.authText);
ok(m.refreshHidden, "云端模式隐藏「立即更新」按钮");
ok(m.libVisible, "全库搜索按钮可见");
ok(m.favCount === "0", "未登录收藏数为 0", m.favCount);

await click("#rankList .card .fav-btn");
await sleep(300);
m = await ev(`({loginOpen: !document.querySelector('#loginModal').hidden, favCount: document.querySelector('#favCount').textContent})`);
ok(m.loginOpen, "未登录点击收藏弹出登录框");
ok(m.favCount === "0", "未登录不能添加收藏", m.favCount);

console.log("[2] 登录");
await ev(`(()=>{const i=document.querySelector('#loginPass'); i.value='wrong-pass-123'; i.dispatchEvent(new Event('input',{bubbles:true})); document.querySelector('#loginSubmit').click();})()`);
await waitFor(`!document.querySelector('#loginError').hidden`, 4000);
m = await ev(`({err: document.querySelector('#loginError').textContent, open: !document.querySelector('#loginModal').hidden})`);
ok(m.open && /不正确/.test(m.err), "错误密码提示「密码不正确」且弹层保留", m.err);

await ev(`(()=>{const i=document.querySelector('#loginPass'); i.value=${JSON.stringify(PW)}; i.dispatchEvent(new Event('input',{bubbles:true})); document.querySelector('#loginSubmit').click();})()`);
const logged = await waitFor(`document.querySelector('#loginModal').hidden && document.querySelector('#authBtn').innerText.includes('airende')`, 6000);
ok(logged, "正确密码登录后弹层关闭，顶栏显示 airende");

console.log("[3] 收藏与备注写入云端（不影响账号已有收藏）");
const beforeIds = await ev(`fetch('/api/favs',{cache:'no-store'}).then(r=>r.json()).then(j=>(j.favs||[]).map(f=>f.id))`);
const baseIds = Array.isArray(beforeIds) ? beforeIds : [];
const baseCount = baseIds.length;
ok((await ev(`document.querySelector('#favCount').textContent`)) === String(baseCount), "登录后加载账号已有收藏", baseCount);
let favId = await ev(`(() => {
  const existing = new Set(${JSON.stringify(baseIds)});
  const cards = [...document.querySelectorAll('#rankList .card')];
  const el = cards.find(c => !existing.has(c.getAttribute('data-id'))) || cards[0];
  return el.getAttribute('data-id');
})()`);
ok(!baseIds.includes(favId), "选定一个未被收藏的项目做测试（保留已有收藏）", favId);
const favCard = `document.querySelector('#rankList .card[data-id="${favId}"]')`;
await click(`#rankList .card[data-id="${favId}"] .fav-btn`);
const favModalOpen = await waitFor(`!document.querySelector('#favModal').hidden && document.querySelector('#favModalRepo').textContent === ${JSON.stringify(favId)}`, 3000);
ok(favModalOpen, "登录后点击收藏弹出写备注弹层", favId);
await ev(`(()=>{const ta=document.querySelector('#favNoteInput'); ta.value='云端备注测试：打算周末部署试试'; ta.dispatchEvent(new Event('input',{bubbles:true}));})()`);
await sleep(150);
m = await ev(`({count: document.querySelector('#favNoteCount').textContent, val: Array.from(document.querySelector('#favNoteInput').value).length})`);
ok(m.count === m.val + "/120", "收藏备注弹层计数正确", m.count);
await click("#favSaveBtn");
await waitFor(`document.querySelector('#favCount').textContent === '${baseCount + 1}' && document.querySelector('#favModal').hidden`, 5000);
m = await ev(`({favCount: document.querySelector('#favCount').textContent, isFav: ${favCard}.querySelector('.fav-btn').getAttribute('aria-pressed'), toast: document.querySelector('.toast')?.innerText.replace(/\\s+/g,' ') || ''})`);
ok(m.favCount === String(baseCount + 1) && m.isFav === "true" && m.toast.includes("已收藏并记下备注"), "收藏并保存备注成功", m);

await ev(`document.querySelector('.main-tab[data-view="fav"]').click()`);
const noteText = `'云端备注测试：打算周末部署试试'`;
const noteSaved = await waitFor(`document.querySelector('#rankList .card[data-id="${favId}"] .note-text')?.textContent.trim() === ${noteText}`, 5000);
ok(noteSaved, "收藏时填写的备注显示在收藏夹卡片中");
await click(`#rankList .card[data-id="${favId}"] .note-edit-btn`);
await sleep(200);
await ev(`(()=>{const ta=document.querySelector('#rankList .card[data-id="${favId}"] textarea'); ta.value='云端备注测试（改）'; ta.dispatchEvent(new Event('input',{bubbles:true}));})()`);
await click(`#rankList .card[data-id="${favId}"] [data-action="save-note"]`);
await waitFor(`document.querySelector('#rankList .card[data-id="${favId}"] .note-text')?.textContent.trim() === '云端备注测试（改）'`, 5000);
m = await ev(`${favCard}.querySelector('.note-text')?.textContent.trim()`);
ok(m === "云端备注测试（改）", "收藏夹内仍可编辑备注", m);

console.log("[4] 刷新后从云端恢复");
await send("Page.navigate", { url: BASE + "/?cloudcheck=2#favorites" });
const restored = await waitFor(`document.querySelector('#authBtn')?.innerText.includes('airende') && document.querySelectorAll('#rankList .card').length===${baseCount + 1}`, 10000);
m = await ev(`({hash: location.hash, favCount: document.querySelector('#favCount').textContent, meta: document.querySelector('#listMeta')?.textContent, note: document.querySelector('#rankList .card[data-id="${favId}"] .note-text')?.textContent.trim(), ids: [...document.querySelectorAll('#rankList .card')].map(c => c.getAttribute('data-id'))})`);
ok(restored && m.favCount === String(baseCount + 1) && m.ids.includes(favId) && baseIds.every((id) => m.ids.includes(id)), "刷新页面后登录态、已有收藏与新增测试收藏都从云端恢复", { count: m.favCount, base: baseCount });
ok((m.meta || "").includes("已同步到云端"), "收藏夹说明为已同步到云端", m.meta);
ok(m.note === "云端备注测试（改）", "刷新后备注仍在", m.note);

console.log("[5] 清理测试收藏、退出登录");
await click(`#rankList .card[data-id="${favId}"] .fav-btn`);
await waitFor(`document.querySelector('#favCount').textContent === '${baseCount}'`, 5000);
await waitFor(`fetch('/api/favs',{cache:'no-store'}).then(r=>r.json()).then(j=>(j.favs||[]).length===${baseCount})`, 5000);
const afterIds = await ev(`fetch('/api/favs',{cache:'no-store'}).then(r=>r.json()).then(j=>(j.favs||[]).map(f=>f.id))`);
m = await ev(`({favCount: document.querySelector('#favCount').textContent})`);
ok(Array.isArray(afterIds) && m.favCount === String(baseCount) && afterIds.length === baseCount && baseIds.every((id) => afterIds.includes(id)), "仅移除测试收藏，账号已有收藏完好保留", { before: baseCount, after: afterIds?.length });
await click("#authBtn");
await waitFor(`document.querySelector('#authBtn').innerText.trim()==='登录' && document.querySelector('#favCount').textContent==='0'`, 5000);
m = await ev(`({authText: document.querySelector('#authBtn').innerText.trim(), favCount: document.querySelector('#favCount').textContent})`);
ok(m.authText === "登录" && m.favCount === "0", "退出登录后顶栏恢复「登录」且收藏清空", m);
await ev(`document.querySelector('.main-tab[data-view="fav"]').click()`);
await sleep(300);
m = await ev(`({empty: !document.querySelector('#emptyState').hidden, text: document.querySelector('#emptyState').innerText.replace(/\\s+/g,' '), hasLoginBtn: !!document.querySelector('#emptyState [data-action="open-login"]')})`);
ok(m.empty && m.hasLoginBtn && m.text.includes("登录后查看云端收藏"), "退出后收藏夹显示登录引导", m.text.slice(0, 40));

console.log("[6] 控制台错误");
ok(errors.length === 0, "无 JS 控制台错误", errors.slice(0, 3));

console.log(fail === 0 ? "\nALL CLOUD UI CHECKS PASSED" : `\nCLOUD UI FAILURES: ${fail}`);
ws.close();
chrome.kill("SIGTERM");
process.exit(fail === 0 ? 0 : 1);
