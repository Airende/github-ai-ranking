/*
 * 交互自检 + 多状态截图（直连 Chrome DevTools Protocol，零第三方依赖）
 * 用法：先启动 http://127.0.0.1:8899 本地服务，再 node tools/cdp-check.mjs
 * 输出：/tmp/aihn-shots/*.png 与终端断言结果
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const PORT = 9333;
const BASE = "http://127.0.0.1:8899/index.html";
const OUT = "/tmp/aihn-shots";
fs.mkdirSync(OUT, { recursive: true });
fs.rmSync("/tmp/aihn-cdp-profile", { recursive: true, force: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
const ok = (cond, msg, extra = "") => {
  console.log(`${cond ? "  PASS" : "  FAIL"}  ${msg}${extra ? "  -> " + extra : ""}`);
  if (!cond) failures++;
};

const chrome = spawn(CHROME, [
  "--headless=new", "--no-sandbox", "--disable-gpu", "--hide-scrollbars",
  `--remote-debugging-port=${PORT}`, "--user-data-dir=/tmp/aihn-cdp-profile",
  "--window-size=1440,900", "--force-device-scale-factor=1", "about:blank"
], { stdio: "ignore" });

async function getTarget() {
  for (let i = 0; i < 60; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      const page = list.find((t) => t.type === "page");
      if (page) return page.webSocketDebuggerUrl;
    } catch (e) {}
    await sleep(200);
  }
  throw new Error("Chrome DevTools 未就绪");
}

const wsUrl = await getTarget();
const ws = new WebSocket(wsUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });

let seq = 0;
const pending = new Map();
ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(msg.error.message)); else resolve(msg.result);
  }
};
function send(method, params = {}) {
  const id = ++seq;
  ws.send(JSON.stringify({ id, method, params }));
  return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
}
async function evaluate(expr) {
  const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error("eval error: " + JSON.stringify(r.exceptionDetails.exception?.description || r.exceptionDetails.text));
  return r.result.value;
}
async function waitFor(expr, timeout = 4000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    try { if (await evaluate(expr)) return true; } catch (e) {}
    await sleep(80);
  }
  return false;
}
async function shot(name, full = false) {
  let params = { format: "png", fromSurface: true };
  if (full) {
    const m = await send("Page.getLayoutMetrics");
    const { width, height } = m.cssContentSize;
    params = { ...params, captureBeyondViewport: true, clip: { x: 0, y: 0, width, height: Math.min(height, 6000), scale: 1 } };
  }
  const r = await send("Page.captureScreenshot", params);
  fs.writeFileSync(path.join(OUT, name), Buffer.from(r.data, "base64"));
  console.log("  shot:", name);
}
async function setViewport(width, height, mobile = false) {
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: mobile ? 2 : 1, mobile });
}
async function goto(url, settle = 700) {
  // 先进 about:blank，确保 hash 相同的地址也会整页重载，重新读取 localStorage
  await send("Page.navigate", { url: "about:blank" });
  await sleep(120);
  await send("Page.navigate", { url });
  await waitFor("document.readyState === 'complete' && location.href !== 'about:blank'", 6000);
  await sleep(settle);
}
const clickBoard = async (id) => {
  await evaluate(`document.querySelector('#boardRail .board-tab[data-board="${id}"]').click()`);
  await sleep(450);
};

await send("Page.enable");
await send("Runtime.enable");
await send("Log.enable");

/* ============ 1. 桌面端 1440x900 首屏 ============ */
console.log("\n[1] 桌面端首屏 1440×900（浅色 · 日榜）");
await setViewport(1440, 900, false);
await goto(BASE);

let m = await evaluate(`(() => {
  const cards = [...document.querySelectorAll('#rankList .card')];
  const vh = innerHeight;
  const tabs = [...document.querySelectorAll('#boardRail .board-tab')];
  const rows = new Set(tabs.map(p => p.offsetTop)).size;
  const overflow = [...document.querySelectorAll('body *')].filter(el => {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return false;
    if (el.closest('.board-rail') && el.closest('.board-rail') !== el) return false;
    if (getComputedStyle(el).position === 'fixed') return false;
    return r.right > document.documentElement.clientWidth + 1;
  }).map(el => el.tagName + '.' + (el.className && el.className.baseVal !== undefined ? el.className.baseVal : el.className));
  return {
    boardTabs: tabs.map(t => t.textContent), dividers: document.querySelectorAll('#boardRail .board-divider').length,
    tabRows: rows, tabsRight: Math.round(tabs[tabs.length-1].getBoundingClientRect().right),
    railRight: Math.round(document.querySelector('.board-rail').getBoundingClientRect().right),
    activeBoards: tabs.filter(t => t.classList.contains('is-active')).map(t => t.dataset.board),
    cards: cards.length, full: cards.filter(c => c.getBoundingClientRect().bottom <= vh).length,
    firstTop: Math.round(cards[0].getBoundingClientRect().top), cardH: Math.round(cards[0].getBoundingClientRect().height),
    toolbarH: Math.round(document.querySelector('.toolbar').getBoundingClientRect().height),
    sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth,
    overflow: overflow.slice(0, 6), newCount: document.querySelectorAll('.delta-new').length,
    h1: document.querySelectorAll('h1').length, title: document.querySelector('#listTitle').textContent,
    eyebrow: document.querySelector('#listEyebrow').textContent, meta: document.querySelector('#listMeta').textContent,
    dataBoardCount: Object.keys(window.AIHN_DATA.rankings).length,
    dataProjects: Object.keys(window.AIHN_DATA.projects).length
  };
})()`);
console.log("  metrics:", JSON.stringify(m));
ok(m.boardTabs.length === 11 && m.dividers === 1, "11 个一级榜单平铺在同一行（周期榜 3 + 分类榜 8，1 条分隔线）", m.boardTabs.join(" / "));
ok(m.tabRows === 1, "1440 宽度下 11 个一级榜单单行显示", `rows=${m.tabRows}, 末项 right=${m.tabsRight}, rail right=${m.railRight}`);
ok(m.activeBoards.join() === "daily", "默认选中日榜");
ok(m.dataBoardCount === 11 && m.dataProjects === 160, "数据：11 个一级榜单、160 个项目", `${m.dataBoardCount} / ${m.dataProjects}`);
ok(m.cards === 20 && m.newCount === 6, "日榜渲染 Top 20，含 6 个新上榜", String(m.cards));
ok(m.meta === "对比昨日榜单 · 20 个项目 · 6 个新上榜", "榜单头信息：对比昨日榜单 · 20 个项目 · 6 个新上榜", m.meta);
ok(m.full >= 4, "首屏（900 高）完整展示 ≥4 张卡片", `完整=${m.full}，首卡 top=${m.firstTop}，卡高=${m.cardH}`);
ok(m.sw === m.cw && m.overflow.length === 0, "桌面端无横向溢出/越界元素", `${m.sw}/${m.cw} ${m.overflow.join(", ")}`);
ok(m.h1 === 1, "唯一 h1");
const dailyMem0 = await evaluate(`(() => {
  const r = window.AIHN_DATA.rankings.daily;
  const i = r.findIndex(x => x.id === 'mem0ai/mem0');
  const card = document.querySelector('#rankList .card[data-id="mem0ai/mem0"]');
  return { idx: i + 1, dataDelta: r[i].delta, dataGrowth: r[i].growth, cls: card.querySelector('.delta').className, txt: card.querySelector('.delta').textContent.trim() };
})()`);
console.log("  日榜 mem0 渲染：", JSON.stringify(dailyMem0));
await shot("desktop-light.png");
await shot("desktop-light-full.png", true);

/* ============ 2. 一级榜单切换：分类榜独立 Top 20 与独立快照 ============ */
console.log("\n[2] 一级榜单切换：分类榜各自独立 Top 20 / 独立快照");
await clickBoard("rag");
m = await evaluate(`(() => {
  const cards = [...document.querySelectorAll('#rankList .card')];
  const cats = [...new Set([...document.querySelectorAll('#rankList .cat-tag')].map(e => e.textContent))];
  return {
    cards: cards.length, cats, title: document.querySelector('#listTitle').textContent, eyebrow: document.querySelector('#listEyebrow').textContent,
    meta: document.querySelector('#listMeta').textContent, newCount: document.querySelectorAll('.delta-new').length,
    active: [...document.querySelectorAll('#boardRail .board-tab.is-active')].map(t => t.dataset.board),
    pressed: document.querySelectorAll('#boardRail .board-tab[aria-pressed="true"]').length,
    firstRepo: document.querySelector('#rankList .repo-name').textContent,
    firstDelta: document.querySelector('#rankList .delta').className,
    hasDaily: !!document.querySelector('#boardRail [data-board="daily"][aria-pressed="false"]')
  };
})()`);
ok(m.cards === 20 && m.cats.length === 1 && m.cats[0] === "知识库 / RAG", "切换到「知识库/RAG」：Top 20 且全部属于该分类", JSON.stringify({ cards: m.cards, cats: m.cats }));
ok(m.title === "知识库 / RAG · Top 20" && m.eyebrow === "CATEGORY · RAG", "标题/眉标随一级榜单切换", `${m.title} | ${m.eyebrow}`);
ok(m.meta === "对比上次快照 · 20 个项目 · 4 个新上榜" && m.newCount === 4, "分类榜有独立快照头信息：对比上次快照 · 4 个新上榜", m.meta);
ok(m.active.join() === "rag" && m.pressed === 1 && m.hasDaily, "仅 rag 一个一级榜单处于选中态（日榜已取消选中）");
ok(m.firstRepo === "ragflow" && m.firstDelta.includes("delta-new"), "RAG 榜榜首为 ragflow 且为本榜新上榜", `${m.firstRepo} / ${m.firstDelta}`);
const ragMem0 = await evaluate(`(() => {
  const r = window.AIHN_DATA.rankings.rag;
  const i = r.findIndex(x => x.id === 'mem0ai/mem0');
  const card = document.querySelector('#rankList .card[data-id="mem0ai/mem0"]');
  return { idx: i + 1, dataDelta: r[i].delta, dataGrowth: r[i].growth, cls: card.querySelector('.delta').className, txt: card.querySelector('.delta').textContent.trim(), growth: card.querySelector('.growth').textContent.trim() };
})()`);
console.log("  RAG 榜 mem0 渲染：", JSON.stringify(ragMem0));
ok(ragMem0.idx === 2 && ragMem0.dataDelta === 3 && (ragMem0.cls.includes("delta-up") || ragMem0.dataDelta === 0), "RAG 榜展示的是该榜自己的快照 delta（+3）", JSON.stringify({ cls: ragMem0.cls, txt: ragMem0.txt }));
ok(dailyMem0.dataDelta === 5 && ragMem0.dataDelta === 3 && dailyMem0.dataDelta !== ragMem0.dataDelta, "同一项目在不同榜单使用各自独立快照：日榜 delta=+5，RAG 榜 delta=+3");
await shot("desktop-board-rag.png");

await clickBoard("gaming");
m = await evaluate(`(() => {
  const cats = [...new Set([...document.querySelectorAll('#rankList .cat-tag')].map(e => e.textContent))];
  return { cards: document.querySelectorAll('#rankList .card').length, cats, title: document.querySelector('#listTitle').textContent, meta: document.querySelector('#listMeta').textContent, newCount: document.querySelectorAll('.delta-new').length, firstRepo: document.querySelector('#rankList .repo-name').textContent, firstNew: document.querySelector('#rankList .delta').classList.contains('delta-new') };
})()`);
ok(m.cards === 20 && m.cats.join() === "AI 游戏与交互" && m.title === "AI 游戏与交互 · Top 20" && m.newCount === 5 && m.firstRepo === "Cradle" && m.firstNew, "切换到「AI 游戏与交互」：独立 Top 20、5 个新上榜、榜首 Cradle 为新上榜", JSON.stringify(m));
await shot("desktop-board-gaming.png");

// 分类榜上的「仅看本榜新上榜」
await evaluate(`(() => { const el = document.querySelector('#newOnly'); el.checked = true; el.dispatchEvent(new Event('change', {bubbles:true})); })()`);
await sleep(250);
m = await evaluate(`({cards: document.querySelectorAll('#rankList .card').length, allNew: [...document.querySelectorAll('#rankList .delta')].every(d => d.classList.contains('delta-new')), meta: document.querySelector('#listMeta').textContent})`);
ok(m.cards === 5 && m.allNew, "分类榜内「仅看本榜新上榜」筛出该榜自己的 5 个新上榜", JSON.stringify(m));
await evaluate(`(() => { const el = document.querySelector('#newOnly'); el.checked = false; el.dispatchEvent(new Event('change', {bubbles:true})); })()`);
await sleep(200);

await clickBoard("weekly");
m = await evaluate(`({cards: document.querySelectorAll('#rankList .card').length, title: document.querySelector('#listTitle').textContent, eyebrow: document.querySelector('#listEyebrow').textContent, first: document.querySelector('#rankList .repo-name').textContent, newCount: document.querySelectorAll('.delta-new').length, meta: document.querySelector('#listMeta').textContent})`);
ok(m.cards === 20 && m.title === "周榜 · Top 20" && m.first === "ollama" && m.newCount === 5 && m.meta === "对比上周榜单 · 20 个项目 · 5 个新上榜", "切换到周榜：Top 20 / 榜首 ollama / 5 个新上榜 / 对比上周榜单", JSON.stringify(m));
await shot("desktop-weekly.png");
await clickBoard("monthly");
m = await evaluate(`({title: document.querySelector('#listTitle').textContent, first: document.querySelector('#rankList .repo-name').textContent, newCount: document.querySelectorAll('.delta-new').length, cards: document.querySelectorAll('#rankList .card').length, meta: document.querySelector('#listMeta').textContent})`);
ok(m.title === "月榜 · Top 20" && m.first === "ollama" && m.newCount === 3 && m.cards === 20 && m.meta.includes("对比上月榜单"), "切换到月榜：Top 20 / 3 个新上榜 / 对比上月榜单", JSON.stringify(m));
await clickBoard("daily");
ok(await evaluate(`document.querySelector('#listTitle').textContent === "日榜 · Top 20" && document.querySelectorAll('#rankList .card').length === 20`), "切回日榜：恢复日榜独立的 Top 20");

/* ============ 2b. 搜索 / 筛选 / 快捷键 ============ */
console.log("\n[2b] 搜索、筛选、快捷键");
await evaluate(`(() => { const el = document.querySelector('#newOnly'); el.checked = true; el.dispatchEvent(new Event('change', {bubbles:true})); })()`);
await sleep(200);
m = await evaluate(`({cards: document.querySelectorAll('#rankList .card').length, allNew: [...document.querySelectorAll('#rankList .delta')].every(d => d.classList.contains('delta-new')), meta: document.querySelector('#listMeta').textContent})`);
ok(m.cards === 6 && m.allNew, "日榜「仅看本榜新上榜」= 6 项且全部为新", JSON.stringify(m));
await evaluate(`(() => { const el = document.querySelector('#newOnly'); el.checked = false; el.dispatchEvent(new Event('change', {bubbles:true})); })()`);
await sleep(150);

await evaluate(`(() => { const el = document.querySelector('#searchInput'); el.value = '语音'; el.dispatchEvent(new Event('input', {bubbles:true})); })()`);
await sleep(350);
m = await evaluate(`({cards: document.querySelectorAll('#rankList .card').length, ids: [...document.querySelectorAll('#rankList .repo-name')].map(e=>e.textContent), meta: document.querySelector('#listMeta').textContent, hasClear: document.querySelector('.search').classList.contains('has-value')})`);
ok(m.cards === 2 && m.ids.join(",") === "index-tts,GPT-SoVITS" && m.hasClear, "搜索「语音」命中 2 个项目（index-tts / GPT-SoVITS）", JSON.stringify(m));
await evaluate(`document.querySelector('#searchClear').click()`);
await sleep(200);
ok(await evaluate(`document.querySelectorAll('#rankList .card').length === 20`), "清空搜索恢复 20 项");

await evaluate(`document.activeElement && document.activeElement.blur(); document.dispatchEvent(new KeyboardEvent('keydown', {key:'/', bubbles:true, cancelable:true}))`);
await sleep(120);
ok(await evaluate(`document.activeElement === document.querySelector('#searchInput')`), "按 / 快捷键聚焦搜索框");
await evaluate(`document.activeElement.blur()`);

await evaluate(`(() => { const el = document.querySelector('#searchInput'); el.value = 'zzzz-no-such'; el.dispatchEvent(new Event('input', {bubbles:true})); })()`);
await sleep(350);
m = await evaluate(`({emptyShown: !document.querySelector('#emptyState').hidden, text: document.querySelector('#emptyState').innerText.replace(/\\s+/g,' ').slice(0,60), cards: document.querySelectorAll('#rankList .card').length})`);
ok(m.emptyShown && m.cards === 0 && m.text.includes("没有找到"), "无结果时展示空状态", m.text);
await shot("desktop-empty.png");
await evaluate(`document.querySelector('#emptyState [data-action="clear-filters"]').click()`);
await sleep(250);
ok(await evaluate(`document.querySelectorAll('#rankList .card').length === 20`), "空状态「清除全部筛选」恢复 20 项");

const removedControls = await evaluate(`({ lang: !!document.querySelector('#langFilter'), feat: !!document.querySelector('#featFilter') })`);
ok(removedControls.lang === false && removedControls.feat === false, "语言下拉框与可玩性筛选条已移除", JSON.stringify(removedControls));

/* ============ 3. 收藏夹 + 备注（跨榜单收藏，记录来源榜单快照） ============ */
console.log("\n[3] 收藏夹、备注、导出（跨一级榜单收藏）");
await evaluate(`localStorage.removeItem('aihn-favs-v2')`);
await goto(BASE);
// 收藏备注弹层：点击收藏先弹层，可写备注、仅收藏或取消
const firstRepo = await evaluate(`document.querySelector('#rankList .card').getAttribute('data-id')`);
await evaluate(`document.querySelector('#rankList .fav-btn').click()`);
await sleep(220);
m = await evaluate(`({open: !document.querySelector('#favModal').hidden, repo: document.querySelector('#favModalRepo').textContent, count: document.querySelector('#favNoteCount').textContent, focused: document.activeElement && document.activeElement.id, badge: document.querySelector('#favCount').textContent})`);
ok(m.open && m.repo === firstRepo && m.count === "0/120" && m.focused === "favNoteInput" && m.badge === "0", "点击收藏弹出写备注弹层：显示项目名、计数 0/120、自动聚焦输入框且尚未收藏", JSON.stringify({ repo: m.repo, focused: m.focused }));
await evaluate(`(() => { const ta = document.querySelector('#favNoteInput'); ta.value = '周末部署试试'; ta.dispatchEvent(new Event('input', {bubbles:true})); })()`);
await sleep(120);
m = await evaluate(`({count: document.querySelector('#favNoteCount').textContent})`);
ok(m.count === "6/120", "备注输入实时计数（6/120）", m.count);
await shot("desktop-fav-modal.png");
await evaluate(`document.querySelector('#favModal [data-close-modal]').click()`);
await sleep(180);
m = await evaluate(`({open: !document.querySelector('#favModal').hidden, badge: document.querySelector('#favCount').textContent})`);
ok(!m.open && m.badge === "0", "取消关闭弹层且不产生收藏", JSON.stringify(m));

for (const idx of [0, 4, 8]) {
  await evaluate(`document.querySelectorAll('#rankList .fav-btn')[${idx}].click()`);
  await sleep(160);
  await evaluate(`document.querySelector('#favSkipBtn').click()`);
  await sleep(180);
}
await sleep(300);
m = await evaluate(`({badge: document.querySelector('#favCount').textContent, pressed: document.querySelectorAll('#rankList .fav-btn[aria-pressed="true"]').length, toast: document.querySelector('.toast')?.innerText.replace(/\\s+/g,' ') || ''})`);
ok(m.badge === "3" && m.pressed === 3, "日榜收藏 3 个项目，角标同步为 3", JSON.stringify(m));
console.log("  收藏 toast:", m.toast);
await shot("desktop-toast.png");

// 切到分类榜再收藏
await clickBoard("multimodal");
m = await evaluate(`({active: document.querySelector('#boardRail .board-tab.is-active').dataset.board, cards: document.querySelectorAll('#rankList .card').length, pressed: document.querySelectorAll('#rankList .fav-btn[aria-pressed="true"]').length, firstFav: document.querySelector('#rankList .fav-btn').getAttribute('aria-pressed')})`);
ok(m.active === "multimodal" && m.cards === 20, "切到「视频/图像/音频」分类榜", JSON.stringify(m));
await evaluate(`document.querySelector('#rankList .fav-btn').click()`);
await sleep(180);
await evaluate(`document.querySelector('#favSkipBtn').click()`);
await sleep(300);
m = await evaluate(`({badge: document.querySelector('#favCount').textContent, first: JSON.parse(localStorage.getItem('aihn-favs-v2'))[0]})`);
ok(m.badge === "4" && m.first.id === "comfyanonymous/ComfyUI" && m.first.board === "multimodal" && m.first.growth === 1520, "在分类榜收藏 ComfyUI：记录来源榜单 multimodal 与快照新增 1520", JSON.stringify(m.first));

// 分类榜内「仅看已收藏」
await evaluate(`(() => { const el = document.querySelector('#favOnly'); el.checked = true; el.dispatchEvent(new Event('change', {bubbles:true})); })()`);
await sleep(250);
m = await evaluate(`({cards: document.querySelectorAll('#rankList .card').length, ids: [...document.querySelectorAll('#rankList .repo-name')].map(e=>e.textContent)})`);
ok(m.cards === 2 && m.ids.join() === "ComfyUI,Wan2.2", "分类榜内「仅看已收藏」只显示该榜已收藏的 2 项（ComfyUI + 日榜收藏的 Wan2.2）", JSON.stringify(m));
await evaluate(`(() => { const el = document.querySelector('#favOnly'); el.checked = false; el.dispatchEvent(new Event('change', {bubbles:true})); })()`);
await sleep(200);

// 进入收藏夹
await evaluate(`document.querySelector('.main-tab[data-view="fav"]').click()`);
await sleep(500);
m = await evaluate(`({title: document.querySelector('#listTitle').textContent, eyebrow: document.querySelector('#listEyebrow').textContent, cards: document.querySelectorAll('#rankList .card').length, railHidden: document.querySelector('#boardRailWrap').hidden, exportShown: !document.querySelector('#exportBtn').hidden, savedAt: document.querySelector('#rankList .saved-at')?.textContent.trim(), flags: document.querySelectorAll('.fav-flag').length, meta: document.querySelector('#listMeta').textContent, hash: location.hash, labels: [...document.querySelectorAll('#rankList .stat-label')].map(e => e.textContent), repos: [...document.querySelectorAll('#rankList .repo-name')].map(e => e.textContent), newOnlyHidden: document.querySelector('#newOnly').closest('.toggle').hidden, favOnlyHidden: document.querySelector('#favOnly').closest('.toggle').hidden})`);
ok(m.title === "我的收藏夹" && m.eyebrow === "MY FAVORITES" && m.cards === 4 && m.railHidden && m.exportShown && m.flags === 4 && m.hash === "#favorites", "收藏夹视图：4 张卡片、隐藏一级榜单条、显示导出备份", JSON.stringify({ cards: m.cards, railHidden: m.railHidden, exportShown: m.exportShown }));
ok(m.repos.join(",") === "ComfyUI,OmniParser,markitdown,Wan2.2", "收藏夹按收藏时间倒序（跨榜单收藏）", m.repos.join(", "));
ok(m.labels[0] === "视频/图像/音频新增" && m.labels[1] === "日榜新增", "卡片标注收藏来源榜单的新增口径（分类榜 / 日榜）", JSON.stringify(m.labels));
ok(m.newOnlyHidden && m.favOnlyHidden, "收藏夹视图隐藏与单一榜单相关的筛选开关");
ok(/收藏于 \d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(m.savedAt), "卡片展示收藏时间（精确到分钟）", m.savedAt);
await shot("desktop-fav.png");

// 给第一张卡片（ComfyUI）加备注
await evaluate(`document.querySelector('#rankList .note-add').click()`);
await sleep(300);
m = await evaluate(`({hasTa: !!document.querySelector('#rankList .note-editor textarea'), focused: document.activeElement && document.activeElement.tagName})`);
ok(m.hasTa && m.focused === "TEXTAREA", "点击「添加个人备注」出现输入框并自动聚焦", JSON.stringify(m));
await shot("desktop-fav-editing.png");
await evaluate(`(() => { const ta = document.querySelector('#rankList .note-editor textarea'); ta.value = '视频生成方向的重点跟进对象，周末跑一下它的节点工作流参考设计。'; ta.dispatchEvent(new Event('input', {bubbles:true})); })()`);
await sleep(150);
m = await evaluate(`({count: document.querySelector('#rankList .note-count').textContent, val: document.querySelector('#rankList .note-editor textarea').value.length})`);
ok(m.count === m.val + "/120", "备注字数实时计数", m.count);
await evaluate(`document.querySelector('#rankList .note-editor [data-action="save-note"]').click()`);
await sleep(350);
m = await evaluate(`({note: document.querySelector('#rankList .note-text')?.textContent || '', editing: !!document.querySelector('.note-editor'), saved: JSON.parse(localStorage.getItem('aihn-favs-v2')).find(f=>f.note).note, toast: document.querySelector('.toast')?.innerText.replace(/\\s+/g,' ') || ''})`);
ok(m.note.includes("节点工作流") && !m.editing && m.saved.includes("节点工作流"), "保存备注后展示在卡片内并写入 localStorage", m.note.slice(0, 26) + "…");
ok(m.toast.includes("备注已保存"), "保存备注 toast 提示", m.toast);
await shot("desktop-fav-note.png");

await evaluate(`document.querySelector('#rankList .note-edit-btn').click()`);
await sleep(250);
await evaluate(`(() => { const ta = document.querySelector('#rankList .note-editor textarea'); ta.value = '不应该保存的修改'; ta.dispatchEvent(new Event('input', {bubbles:true})); ta.dispatchEvent(new KeyboardEvent('keydown', {key:'Escape', bubbles:true})); })()`);
await sleep(300);
m = await evaluate(`({editing: !!document.querySelector('.note-editor'), note: document.querySelector('#rankList .note-text')?.textContent || ''})`);
ok(!m.editing && m.note.includes("节点工作流"), "备注编辑中按 Esc 取消，不覆盖原备注");

// 取消收藏 + 撤销（移除第二张 OmniParser）
await evaluate(`document.querySelectorAll('#rankList .fav-btn')[1].click()`);
await sleep(300);
m = await evaluate(`({cards: document.querySelectorAll('#rankList .card').length, badge: document.querySelector('#favCount').textContent, toast: document.querySelector('.toast')?.innerText.replace(/\\s+/g,' ') || '', hasUndo: !!document.querySelector('.toast-action')})`);
ok(m.cards === 3 && m.badge === "3" && m.hasUndo && m.toast.includes("撤销"), "收藏夹内取消收藏 → 3 项并出现「撤销」", JSON.stringify(m));
await evaluate(`document.querySelector('.toast-action').click()`);
await sleep(350);
m = await evaluate(`({cards: document.querySelectorAll('#rankList .card').length, badge: document.querySelector('#favCount').textContent, noteKept: !!document.querySelector('#rankList .note-text')})`);
ok(m.cards === 4 && m.badge === "4" && m.noteKept, "点击「撤销」恢复收藏且备注保留", JSON.stringify(m));
await evaluate(`document.querySelectorAll('#rankList .fav-btn')[1].click()`);
await sleep(300);

// 刷新页面后收藏、备注仍在
await goto(BASE + "#favorites");
m = await evaluate(`({cards: document.querySelectorAll('#rankList .card').length, note: document.querySelector('#rankList .note-text')?.textContent || '', badge: document.querySelector('#favCount').textContent})`);
ok(m.cards === 3 && m.note.includes("节点工作流") && m.badge === "3", "刷新页面（带 #favorites）后收藏与备注仍在", JSON.stringify({ cards: m.cards, badge: m.badge }));

// 导出备份
await evaluate(`document.querySelector('#exportBtn').click()`);
await sleep(400);
m = await evaluate(`document.querySelector('.toast')?.innerText.replace(/\\s+/g,' ') || ''`);
ok(m.includes("已导出 3 条收藏备份"), "点击「导出备份」下载 JSON 备份并提示", m);

/* ============ 4. 空收藏夹与空状态 ============ */
console.log("\n[4] 空收藏夹与空状态");
await evaluate(`localStorage.removeItem('aihn-favs-v2')`);
await goto(BASE + "#favorites");
m = await evaluate(`({empty: !document.querySelector('#emptyState').hidden, text: document.querySelector('#emptyState').innerText.replace(/\\s+/g,' '), exportHidden: document.querySelector('#exportBtn').hidden, badge: document.querySelector('#favCount').textContent})`);
ok(m.empty && m.text.includes("收藏夹还是空的") && m.exportHidden && m.badge === "0", "空收藏夹展示引导空状态", m.text);
await shot("desktop-fav-empty.png");
await evaluate(`document.querySelector('#emptyState [data-action="go-rank"]').click()`);
await sleep(450);
ok(await evaluate(`location.hash === '#board=daily' && document.querySelectorAll('#rankList .card').length === 20 && !document.querySelector('#boardRailWrap').hidden && document.querySelector('#listTitle').textContent === "日榜 · Top 20"`), "空状态「去逛排行榜」切回日榜、恢复一级榜单条并写入 #board=daily");

/* ============ 5. 深色模式与刷新 ============ */
console.log("\n[5] 深色模式与刷新");
await evaluate(`document.querySelector('#themeBtn').click()`);
await sleep(450);
m = await evaluate(`({theme: document.documentElement.getAttribute('data-theme'), stored: localStorage.getItem('aihn-theme'), pressed: document.querySelector('#themeBtn').getAttribute('aria-pressed'), bg: getComputedStyle(document.body).backgroundColor, card: getComputedStyle(document.querySelector('.card')).backgroundColor})`);
ok(m.theme === "dark" && m.stored === "dark" && m.pressed === "true", "切换深色模式并持久化", JSON.stringify(m));
await shot("desktop-dark.png");
await shot("desktop-dark-full.png", true);

const t0 = await evaluate(`document.querySelector('#lastUpdate').textContent`);
await evaluate(`document.querySelector('#refreshBtn').click()`);
await sleep(250);
ok(await evaluate(`document.querySelector('#refreshBtn').classList.contains('is-loading') && document.querySelector('#refreshBtn').getAttribute('aria-busy') === 'true'`), "点击「立即更新」进入加载态");
await sleep(1000);
m = await evaluate(`({t: document.querySelector('#lastUpdate').textContent, toast: document.querySelector('.toast')?.innerText.replace(/\\s+/g,' ') || '', loading: document.querySelector('#refreshBtn').classList.contains('is-loading')})`);
ok(!m.loading && m.toast.includes("演示数据"), "更新完成提示（演示数据）", JSON.stringify(m));
console.log(`  上次更新时间: ${t0} -> ${m.t}`);

console.log("\n[5b] 离线（没有后端）时的兜底行为");
await evaluate(`localStorage.setItem('aihn-lastUpdate', JSON.stringify('2026-12-16T08:00:00+08:00'))`);
await goto(BASE);
await sleep(1900);
m = await evaluate(`({toast: document.querySelector('.toast')?.innerText.replace(/\\s+/g,' ') || '', chip: document.querySelector('.demo-chip').textContent.trim(), live: document.querySelector('.demo-chip').classList.contains('is-live'), demoNoteHidden: document.querySelector('#sourceDemo').hidden, liveNoteHidden: document.querySelector('#sourceLive').hidden, cards: document.querySelectorAll('#rankList .card').length})`);
ok(m.toast === "" && m.chip === "演示数据" && m.live === false && m.demoNoteHidden === false && m.liveNoteHidden === true && m.cards === 20, "无后端时：展示内置演示数据，标签为「演示数据」、页脚为演示说明，不误触发自动更新", JSON.stringify(m));
ok(await evaluate(`!localStorage.getItem('aihn-cache-v1')`), "无后端时不写入实时数据缓存");
await evaluate(`localStorage.removeItem('aihn-lastUpdate')`);

// 深色下收藏夹带备注
await evaluate(`localStorage.setItem('aihn-favs-v2', JSON.stringify([{id:'microsoft/markitdown', savedAt:'2026-12-17T10:25:00+08:00', note:'文档解析预处理的首选，回头接进知识库管线试试。', board:'daily', growth:790},{id:'comfyanonymous/ComfyUI', savedAt:'2026-12-17T10:20:00+08:00', note:'', board:'multimodal', growth:1520}]))`);
await goto(BASE + "#favorites");
await sleep(300);
await shot("desktop-dark-fav.png");
await shot("desktop-dark-fav-full.png", true);

/* ============ 6. 移动端 ============ */
console.log("\n[6] 移动端 375×812（浅色）");
await evaluate(`localStorage.clear()`);
await setViewport(375, 812, true);
await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "light" }] });
await goto(BASE, 800);
await shot("mobile-light.png");
m = await evaluate(`(() => {
  const cards = [...document.querySelectorAll('#rankList .card')];
  const vw = document.documentElement.clientWidth;
  const over = [...document.querySelectorAll('body *')].filter(el => {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return false;
    if (el.closest('.board-rail') && el.closest('.board-rail') !== el) return false; // 榜单条允许横向滚动
    if (getComputedStyle(el).position === 'fixed') return false;
    return r.right > vw + 1;
  }).map(el => el.tagName + '.' + el.className + ':' + Math.round(el.getBoundingClientRect().right));
  const first = cards[0].getBoundingClientRect();
  const stats = cards[0].querySelector('.stats').getBoundingClientRect();
  const body = cards[0].querySelector('.card-body').getBoundingClientRect();
  const rail = document.querySelector('#boardRail');
  return { vw, sw: document.documentElement.scrollWidth, cards: cards.length, firstBottom: Math.round(first.bottom), cardW: Math.round(first.width),
    statsBelowBody: stats.top >= body.bottom - 1, over: over.slice(0,8), topbarH: Math.round(document.querySelector('.topbar').getBoundingClientRect().height),
    railScrollable: rail.scrollWidth > rail.clientWidth, railWrap: getComputedStyle(rail).flexWrap,
    railTabs: document.querySelectorAll('#boardRail .board-tab').length,
    brandRight: Math.round(document.querySelector('.brand').getBoundingClientRect().right),
    refreshLeft: Math.round(document.querySelector('#refreshBtn').getBoundingClientRect().left),
    tabsRight: Math.round(document.querySelector('.main-tabs').getBoundingClientRect().right),
    timeLeft: Math.round(document.querySelector('.update-time').getBoundingClientRect().left) };
})()`);
console.log("  metrics:", JSON.stringify(m));
ok(m.sw === m.vw, "375 宽度无横向溢出", `${m.sw}/${m.vw}`);
ok(m.cards === 20 && m.statsBelowBody, "移动端 20 张卡片，Star 数据折至卡片底部");
ok(m.over.length === 0, "无越界元素", m.over.join(", "));
ok(m.railWrap === "nowrap" && m.railScrollable && m.railTabs === 11, "移动端 11 个一级榜单横向滑动", `scrollable=${m.railScrollable}`);
ok(m.topbarH <= 120 && m.brandRight <= m.refreshLeft && m.tabsRight <= m.timeLeft, "移动端顶栏两行无重叠", `h=${m.topbarH}, brand→${m.brandRight} / refresh←${m.refreshLeft}, tabs→${m.tabsRight} / time←${m.timeLeft}`);
await shot("mobile-light-full.png", true);

// 手机端分类榜（游戏）
await clickBoard("gaming");
await shot("mobile-gaming.png");
m = await evaluate(`({title: document.querySelector('#listTitle').textContent, cards: document.querySelectorAll('#rankList .card').length, sw: document.documentElement.scrollWidth, vw: document.documentElement.clientWidth})`);
ok(m.title === "AI 游戏与交互 · Top 20" && m.cards === 20 && m.sw === m.vw, "手机端切换到分类榜「AI 游戏与交互」正常无溢出", JSON.stringify(m));

// 手机端周榜
await clickBoard("weekly");
await shot("mobile-weekly-full.png", true);
m = await evaluate(`({sw: document.documentElement.scrollWidth, vw: document.documentElement.clientWidth})`);
ok(m.sw === m.vw, "手机端周榜无横向溢出", JSON.stringify(m));

// 手机端收藏夹 + 深色
await evaluate(`localStorage.setItem('aihn-theme','dark'); localStorage.setItem('aihn-favs-v2', JSON.stringify([{id:'microsoft/markitdown', savedAt:'2026-12-17T10:25:00+08:00', note:'文档解析预处理的首选，回头接进知识库管线试试。', board:'daily', growth:790},{id:'comfyanonymous/ComfyUI', savedAt:'2026-12-17T10:20:00+08:00', note:'', board:'multimodal', growth:1520}]))`);
await goto(BASE + "#favorites", 800);
await shot("mobile-dark-fav.png");
await shot("mobile-dark-fav-full.png", true);
m = await evaluate(`({sw: document.documentElement.scrollWidth, vw: document.documentElement.clientWidth, cards: document.querySelectorAll('#rankList .card').length, label: document.querySelector('#rankList .stat-label').textContent})`);
ok(m.sw === m.vw && m.cards === 2 && m.label === "日榜新增", "手机端深色收藏夹无溢出，且标注来源榜单日榜新增", JSON.stringify(m));

/* ============ 7. 平板 & 小桌面宽度 ============ */
console.log("\n[7] 768 / 1024 / 1280 / 320 宽度溢出检查");
await evaluate(`localStorage.clear()`);
for (const [w, h, mobile] of [[768, 1024, true], [1024, 768, false], [1280, 800, false], [320, 640, true]]) {
  await setViewport(w, h, mobile);
  await goto(BASE, 500);
  const r = await evaluate(`(() => {
    const vw = document.documentElement.clientWidth;
    const over = [...document.querySelectorAll('body *')].filter(el => {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return false;
      if (el.closest('.board-rail') && el.closest('.board-rail') !== el) return false;
      if (getComputedStyle(el).position === 'fixed') return false;
      return r.right > vw + 1;
    }).map(el => el.tagName + '.' + el.className + ':' + Math.round(el.getBoundingClientRect().right));
    const tabs = [...document.querySelectorAll('#boardRail .board-tab')];
    return { vw, sw: document.documentElement.scrollWidth, over: over.slice(0,5), topbarH: Math.round(document.querySelector('.topbar').getBoundingClientRect().height), tabRows: new Set(tabs.map(t => t.offsetTop)).size };
  })()`);
  ok(r.sw === r.vw && r.over.length === 0, `${w}px 宽度无横向溢出`, JSON.stringify(r));
  if (w === 768 || w === 1024 || w === 320) await shot(`width-${w}.png`);
}

/* ============ 8. 禁用 JS 的静态兜底 ============ */
console.log("\n[8] 禁用 JavaScript 的静态兜底");
await setViewport(1440, 900, false);
await send("Emulation.setScriptExecutionDisabled", { value: true });
await goto(BASE, 500);
m = await evaluate(`({items: document.querySelectorAll('.noscript-list li').length, note: document.querySelector('.noscript-note')?.offsetHeight > 0, first: document.querySelector('.noscript-list .ns-name')?.textContent || ''})`);
ok(m.items === 20 && m.note && m.first === "Wan-Video/Wan2.2", "无 JS 时展示日榜 Top 20 静态快照（由 noscript 渲染）", JSON.stringify(m));
await shot("nojs.png");
await send("Emulation.setScriptExecutionDisabled", { value: false });

ws.close();
chrome.kill("SIGTERM");
await sleep(300);
console.log("\n==========================================");
console.log(failures === 0 ? "ALL CHECKS PASSED" : `FAILURES: ${failures}`);
process.exit(failures === 0 ? 0 : 1);
