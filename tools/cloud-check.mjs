/**
 * 云端站点浏览器端到端自检（针对 Cloudflare 部署地址）。
 * 覆盖：游客模式（收藏存浏览器本地 + 提醒）与管理员登录（云端同步，非破坏性）。
 * 用法：CLOUD_BASE=https://github-ranking.airende.vip CLOUD_PW='管理员密码' node tools/cloud-check.mjs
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
const LOADED = `document.querySelector('.demo-chip')?.textContent.trim()==='云端数据' && document.querySelectorAll('#rankList .card').length===20`;

await send("Page.enable");
await send("Runtime.enable");
await send("Network.enable");
await send("Network.clearBrowserCookies");

await send("Page.navigate", { url: BASE + "/?cloudcheck=1" });
const loaded = await waitFor(LOADED, 15000);
ok(loaded, "云端站点加载：云端数据标识 + 日榜 20 张卡片");
// 清掉上次自检残留的本地收藏，保证从游客空收藏夹开始（只影响本自检专用 profile）
await ev(`(()=>{ try { localStorage.removeItem('aihn-favs-v2'); } catch(e){} return 1 })()`);
await send("Page.navigate", { url: BASE + "/?cloudcheck=1" });
await waitFor(LOADED, 15000);

console.log("[1] 游客模式：点击登录提示暂不支持注册");
let m = await ev(`({authVisible: !document.querySelector('#authBtn').hidden, authText: document.querySelector('#authBtn').innerText.trim(), refreshHidden: document.querySelector('#refreshBtn').hidden, favCount: document.querySelector('#favCount').textContent, libVisible: !document.querySelector('#libToggle').hidden})`);
ok(m.authVisible && m.authText === "登录", "顶栏显示「登录」按钮", m.authText);
ok(m.refreshHidden, "云端模式隐藏「立即更新」按钮");
ok(m.libVisible, "全库搜索按钮可见");
ok(m.favCount === "0", "游客初始收藏数为 0", m.favCount);

await click("#authBtn");
const guestOpen = await waitFor(`!document.querySelector('#guestModal').hidden`, 3000);
ok(guestOpen, "点击「登录」弹出游客模式说明");
m = await ev(`({title: document.querySelector('#guestTitle').textContent, sub: document.querySelector('#guestModal .modal-sub').textContent, points: document.querySelector('#guestModal .guest-points').innerText.replace(/\\s+/g,' '), loginFormOpen: !document.querySelector('#loginModal').hidden, adminLink: !!document.querySelector('#adminLoginLink')})`);
ok(m.title.includes("暂不支持注册") && m.sub.includes("仅支持游客模式"), "弹层说明暂不支持注册、目前仅支持游客模式", m.title);
ok(m.points.includes("本机浏览器") && m.points.includes("不会上传服务器"), "弹层列出本机保存与丢失风险提醒");
ok(!m.loginFormOpen && m.adminLink, "默认不直接展示账号密码表单（仅保留管理员登录入口）");
await click('#guestModal [data-modal-act="guest-ok"]');
await waitFor(`document.querySelector('#guestModal').hidden`, 2000);
ok(await ev(`document.querySelector('#guestModal').hidden`), "点「知道了，继续逛」关闭说明");

console.log("[2] 游客收藏写入浏览器本地并带提醒");
const guestId = await ev(`document.querySelector('#rankList .card').getAttribute('data-id')`);
await click(`#rankList .card[data-id="${guestId}"] .fav-btn`);
const favModalOpen = await waitFor(`!document.querySelector('#favModal').hidden && document.querySelector('#favModalRepo').textContent === ${JSON.stringify(guestId)}`, 3000);
ok(favModalOpen, "游客点击收藏弹出写备注弹层", guestId);
m = await ev(`({tip: document.querySelector('#favModalTip').textContent, loginOpen: !document.querySelector('#loginModal').hidden})`);
ok(m.tip.includes("游客模式") && m.tip.includes("本机浏览器") && m.tip.includes("不会上传服务器"), "收藏备注弹层显示游客模式本机保存提醒", m.tip);
ok(!m.loginOpen, "游客收藏不要求登录");
await ev(`(()=>{const ta=document.querySelector('#favNoteInput'); ta.value='游客备注测试：打算周末部署试试'; ta.dispatchEvent(new Event('input',{bubbles:true}));})()`);
await sleep(150);
m = await ev(`({count: document.querySelector('#favNoteCount').textContent, val: Array.from(document.querySelector('#favNoteInput').value).length})`);
ok(m.count === m.val + "/120", "收藏备注弹层计数正确", m.count);
await click("#favSaveBtn");
await waitFor(`document.querySelector('#favCount').textContent === '1' && document.querySelector('#favModal').hidden`, 5000);
m = await ev(`({favCount: document.querySelector('#favCount').textContent, isFav: document.querySelector('#rankList .card[data-id="${guestId}"] .fav-btn').getAttribute('aria-pressed'), toast: document.querySelector('.toast')?.innerText.replace(/\\s+/g,' ') || '', stored: (JSON.parse(localStorage.getItem('aihn-favs-v2')||'[]')||[]).length})`);
ok(m.favCount === "1" && m.isFav === "true" && m.toast.includes("已收藏并记下备注") && m.toast.includes("已存本机浏览器"), "游客收藏成功，提示已存本机浏览器", m.toast);
ok(m.stored === 1, "收藏写入浏览器 localStorage", m.stored);

await ev(`document.querySelector('.main-tab[data-view="fav"]').click()`);
const noteSaved = await waitFor(`document.querySelector('#rankList .card[data-id="${guestId}"] .note-text')?.textContent.trim() === '游客备注测试：打算周末部署试试'`, 5000);
ok(noteSaved, "游客收藏备注显示在收藏夹卡片中");
m = await ev(`({bannerHidden: document.querySelector('#guestBanner').hidden, banner: document.querySelector('#guestBanner').innerText.replace(/\\s+/g,' '), meta: document.querySelector('#listMeta')?.textContent || ''})`);
ok(!m.bannerHidden && m.banner.includes("游客模式") && m.banner.includes("本机浏览器"), "收藏夹顶部显示游客模式提醒条", m.banner.slice(0, 40));
ok(m.meta.includes("保存在本机浏览器（游客模式）"), "收藏夹说明标注保存位置", m.meta);
await click(`#rankList .card[data-id="${guestId}"] .note-edit-btn`);
await sleep(200);
await ev(`(()=>{const ta=document.querySelector('#rankList .card[data-id="${guestId}"] textarea'); ta.value='游客备注测试（改）'; ta.dispatchEvent(new Event('input',{bubbles:true}));})()`);
await click(`#rankList .card[data-id="${guestId}"] [data-action="save-note"]`);
const edited = await waitFor(`document.querySelector('#rankList .card[data-id="${guestId}"] .note-text')?.textContent.trim() === '游客备注测试（改）'`, 5000);
ok(edited, "游客收藏夹内仍可编辑备注");

console.log("[3] 刷新后游客收藏从本地恢复");
await send("Page.navigate", { url: BASE + "/?cloudcheck=2#favorites" });
const guestRestored = await waitFor(`document.querySelectorAll('#rankList .card').length===1 && document.querySelector('#listMeta')?.textContent.includes('本机浏览器')`, 12000);
m = await ev(`({hash: location.hash, authText: document.querySelector('#authBtn')?.innerText.trim(), favCount: document.querySelector('#favCount').textContent, meta: document.querySelector('#listMeta')?.textContent, note: document.querySelector('#rankList .card[data-id="${guestId}"] .note-text')?.textContent.trim(), bannerHidden: document.querySelector('#guestBanner').hidden})`);
ok(guestRestored && m.authText === "登录" && m.favCount === "1" && m.note === "游客备注测试（改）", "刷新后游客态、收藏与备注均从本机恢复", m);
ok(!m.bannerHidden, "刷新后收藏夹仍显示游客模式提醒条");

console.log("[4] 管理员仍可正常登录（云端同步，非破坏性）");
await click("#authBtn");
await waitFor(`!document.querySelector('#guestModal').hidden`, 3000);
await click("#adminLoginLink");
const loginOpen = await waitFor(`!document.querySelector('#loginModal').hidden && document.querySelector('#guestModal').hidden`, 3000);
ok(loginOpen, "说明弹层里的「管理员登录」打开管理员登录框");
await ev(`(()=>{const i=document.querySelector('#loginPass'); i.value='wrong-pass-123'; i.dispatchEvent(new Event('input',{bubbles:true})); document.querySelector('#loginSubmit').click();})()`);
await waitFor(`!document.querySelector('#loginError').hidden`, 4000);
m = await ev(`({err: document.querySelector('#loginError').textContent, open: !document.querySelector('#loginModal').hidden})`);
ok(m.open && /不正确/.test(m.err), "错误密码提示「密码不正确」且弹层保留", m.err);

await ev(`(()=>{const i=document.querySelector('#loginPass'); i.value=${JSON.stringify(PW)}; i.dispatchEvent(new Event('input',{bubbles:true})); document.querySelector('#loginSubmit').click();})()`);
const logged = await waitFor(`document.querySelector('#loginModal').hidden && document.querySelector('#authBtn').innerText.includes('airende')`, 8000);
ok(logged, "正确密码登录后弹层关闭，顶栏显示 airende");

const beforeIds = await ev(`fetch('/api/favs',{cache:'no-store'}).then(r=>r.json()).then(j=>(j.favs||[]).map(f=>f.id))`);
const baseIds = Array.isArray(beforeIds) ? beforeIds : [];
const baseCount = baseIds.length;
const cloudLoaded = await waitFor(`document.querySelector('#favCount').textContent==='${baseCount}'`, 6000);
ok(cloudLoaded, "登录后加载账号已有云端收藏（不影响既有收藏）", baseCount);
m = await ev(`({meta: document.querySelector('#listMeta')?.textContent || '', bannerHidden: document.querySelector('#guestBanner').hidden})`);
ok(m.meta.includes("已同步到云端") && m.bannerHidden, "管理员登录后收藏夹标注已同步到云端、隐藏游客提醒条", m.meta);

await ev(`document.querySelector('.main-tab[data-view="rank"]').click()`);
await waitFor(`document.querySelectorAll('#rankList .card').length===20`, 5000);
const favId = await ev(`(() => {
  const existing = new Set(${JSON.stringify(baseIds)});
  const cards = [...document.querySelectorAll('#rankList .card')];
  const el = cards.find(c => !existing.has(c.getAttribute('data-id'))) || cards[0];
  return el.getAttribute('data-id');
})()`);
const favIdWasFav = await ev(`document.querySelector('#rankList .card[data-id="${favId}"] .fav-btn').getAttribute('aria-pressed')`);
ok(favIdWasFav === "false", "选定一个未收藏项目做管理员云端收藏测试", favId);
await click(`#rankList .card[data-id="${favId}"] .fav-btn`);
const adminModalOpen = await waitFor(`!document.querySelector('#favModal').hidden && document.querySelector('#favModalRepo').textContent === ${JSON.stringify(favId)}`, 3000);
ok(adminModalOpen, "管理员登录后点击收藏弹出写备注弹层");
m = await ev(`document.querySelector('#favModalTip').textContent`);
ok(m.includes("已登录管理员") && m.includes("云端"), "管理员收藏弹层提示会同步到云端", m);
await ev(`(()=>{const ta=document.querySelector('#favNoteInput'); ta.value='云端备注测试：打算周末部署试试'; ta.dispatchEvent(new Event('input',{bubbles:true}));})()`);
await sleep(120);
await click("#favSaveBtn");
await waitFor(`document.querySelector('#favCount').textContent === '${baseCount + 1}' && document.querySelector('#favModal').hidden`, 5000);
await waitFor(`fetch('/api/favs',{cache:'no-store'}).then(r=>r.json()).then(j=>(j.favs||[]).length===${baseCount + 1})`, 5000);
m = await ev(`({favCount: document.querySelector('#favCount').textContent, toast: document.querySelector('.toast')?.innerText.replace(/\\s+/g,' ') || ''})`);
ok(m.favCount === String(baseCount + 1) && m.toast.includes("已收藏并记下备注") && !m.toast.includes("本机浏览器"), "管理员收藏写入云端成功", m.toast);
const cloudIdsAfterAdd = await ev(`fetch('/api/favs',{cache:'no-store'}).then(r=>r.json()).then(j=>(j.favs||[]).map(f=>f.id))`);
const addedId = Array.isArray(cloudIdsAfterAdd) ? cloudIdsAfterAdd.find((x) => !baseIds.includes(x)) : null;
ok(!!addedId, "云端已新增测试收藏", addedId);

console.log("[5] 管理员刷新恢复、清理测试收藏并退出回游客模式");
await send("Page.navigate", { url: BASE + "/?cloudcheck=3#favorites" });
const adminRestored = await waitFor(`document.querySelector('#authBtn')?.innerText.includes('airende') && document.querySelectorAll('#rankList .card').length===${baseCount + 1}`, 12000);
m = await ev(`({favCount: document.querySelector('#favCount').textContent, meta: document.querySelector('#listMeta')?.textContent, ids: [...document.querySelectorAll('#rankList .card')].map(c => c.getAttribute('data-id'))})`);
ok(adminRestored && m.favCount === String(baseCount + 1) && baseIds.every((id) => m.ids.includes(id)) && m.ids.includes(addedId), "刷新后管理员登录态与云端收藏（含测试项）都恢复", { count: m.favCount, base: baseCount });
ok((m.meta || "").includes("已同步到云端"), "管理员收藏夹说明为已同步到云端", m.meta);

await click(`#rankList .card[data-id="${addedId}"] .fav-btn`);
await waitFor(`document.querySelector('#favCount').textContent === '${baseCount}'`, 5000);
await waitFor(`fetch('/api/favs',{cache:'no-store'}).then(r=>r.json()).then(j=>(j.favs||[]).length===${baseCount})`, 5000);
const afterIds = await ev(`fetch('/api/favs',{cache:'no-store'}).then(r=>r.json()).then(j=>(j.favs||[]).map(f=>f.id))`);
ok(Array.isArray(afterIds) && afterIds.length === baseCount && baseIds.every((id) => afterIds.includes(id)), "仅移除测试收藏，账号已有收藏完好保留", { before: baseCount, after: afterIds?.length });

await click("#authBtn");
const backGuest = await waitFor(`document.querySelector('#authBtn').innerText.trim()==='登录' && document.querySelector('#favCount').textContent==='1'`, 6000);
m = await ev(`({authText: document.querySelector('#authBtn').innerText.trim(), favCount: document.querySelector('#favCount').textContent, meta: document.querySelector('#listMeta')?.textContent || '', bannerHidden: document.querySelector('#guestBanner').hidden, note: document.querySelector('#rankList .card[data-id="${guestId}"] .note-text')?.textContent.trim(), ids: [...document.querySelectorAll('#rankList .card')].map(c => c.getAttribute('data-id'))})`);
ok(backGuest && m.authText === "登录" && m.favCount === "1" && m.ids.includes(guestId) && m.note === "游客备注测试（改）", "退出管理员登录后回到游客模式，本机收藏与备注恢复显示", m);
ok(!m.bannerHidden && (m.meta || "").includes("保存在本机浏览器（游客模式）"), "回到游客模式后提醒条与保存位置说明恢复", m.meta);

console.log("[6] 清空本机收藏后的游客空状态");
await click(`#rankList .card[data-id="${guestId}"] .fav-btn`);
const emptyBack = await waitFor(`document.querySelector('#favCount').textContent==='0' && !document.querySelector('#emptyState').hidden`, 5000);
m = await ev(`({empty: !document.querySelector('#emptyState').hidden, text: document.querySelector('#emptyState').innerText.replace(/\\s+/g,' '), hasLoginBtn: !!document.querySelector('#emptyState [data-action="open-login"]'), stored: (JSON.parse(localStorage.getItem('aihn-favs-v2')||'[]')||[]).length})`);
ok(emptyBack && m.empty && m.text.includes("收藏夹还是空的") && m.text.includes("本机浏览器") && !m.hasLoginBtn, "清空后收藏夹显示游客空状态（无登录引导）", m.text.slice(0, 60));
ok(m.stored === 0, "取消收藏后本地存储同步清空", m.stored);

console.log("[7] 控制台错误");
ok(errors.length === 0, "无 JS 控制台错误", errors.slice(0, 3));

console.log(fail === 0 ? "\nALL CLOUD UI CHECKS PASSED" : `\nCLOUD UI FAILURES: ${fail}`);
ws.close();
chrome.kill("SIGTERM");
process.exit(fail === 0 ? 0 : 1);
