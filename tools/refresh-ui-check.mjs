/*
 * 浏览器内「立即更新」交互自检（快速版，打桩后端响应）：
 *   点「立即更新」→ 按钮加载态 → 轮询 /api/status → 完成后提示「榜单已更新」→ 顶部时间刷新 → 卡片正常。
 *
 * 为什么打桩：真实抓取一次要 1.5–3 分钟，而本机测试环境下无头 Chrome 约 30 秒会被环境回收，
 * 无法让浏览器一直等到真实更新完成；真实抓取流程由 tools/live-check.mjs [5] 直接调接口验证，
 * 这里只验证页面这一侧的交互链路（fetch 走真实页面代码，仅拦截 /api/refresh、/api/status、/api/ranking 的响应）。
 *
 * 用法：先启动后端 http://127.0.0.1:8000，再 node tools/refresh-ui-check.mjs
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const PORT = 9335;
const BASE = "http://127.0.0.1:8000/";
const OUT = "/tmp/aihn-shots";
fs.mkdirSync(OUT, { recursive: true });
fs.rmSync("/tmp/aihn-refresh-ui-profile", { recursive: true, force: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
const ok = (cond, msg, extra = "") => {
  console.log(`${cond ? "  PASS" : "  FAIL"}  ${msg}${extra ? "  -> " + extra : ""}`);
  if (!cond) failures++;
};

const NEW_STAMP = "2026-12-17T15:30:00+08:00"; // 打桩的「更新完成」时间，用来验证页面时间会刷新
const real = await (await fetch(BASE + "api/ranking")).json();
if (!real || !real.meta || real.meta.demo !== false) {
  console.log("需要先启动后端（http://127.0.0.1:8000）");
  process.exit(2);
}

const chrome = spawn(CHROME, [
  "--headless=new", "--no-sandbox", "--disable-gpu", "--hide-scrollbars",
  `--remote-debugging-port=${PORT}`, "--user-data-dir=/tmp/aihn-refresh-ui-profile",
  "--window-size=1440,900", "--force-device-scale-factor=1", "about:blank"
], { stdio: "ignore" });

async function getTarget() {
  for (let i = 0; i < 60; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      const page = list.find((t) => t.type === "page");
      if (page) return page.webSocketDebuggerUrl;
    } catch (e) {}
    await sleep(150);
  }
  throw new Error("Chrome DevTools 未就绪");
}
const ws = new WebSocket(await getTarget());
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
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { if (pending.has(id)) { pending.delete(id); reject(new Error("CDP 超时: " + method)); } }, 15000);
    pending.set(id, { resolve: (v) => { clearTimeout(timer); resolve(v); }, reject: (e) => { clearTimeout(timer); reject(e); } });
  });
}
async function evaluate(expr) {
  const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error("eval error: " + JSON.stringify(r.exceptionDetails.exception?.description || r.exceptionDetails.text));
  return r.result.value;
}
async function waitFor(expr, timeout = 8000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    try { if (await evaluate(expr)) return true; } catch (e) {}
    await sleep(100);
  }
  return false;
}
async function shot(name) {
  const r = await send("Page.captureScreenshot", { format: "png", fromSurface: true });
  fs.writeFileSync(path.join(OUT, name), Buffer.from(r.data, "base64"));
  console.log("  shot:", name);
}
await send("Page.enable");
await send("Runtime.enable");

// 在页面脚本执行前拦截 fetch：只替换三个接口的响应，页面自身逻辑完全照常跑
await send("Page.addScriptToEvaluateOnNewDocument", {
  source: `(() => {
    const orig = window.fetch.bind(window);
    let polls = 0;
    window.__sim = { refreshCalls: 0, statusCalls: 0, rankingCalls: 0 };
    window.fetch = function (input, init) {
      const url = typeof input === "string" ? input : input.url;
      if (url.indexOf("/api/refresh") === 0) {
        window.__sim.refreshCalls++;
        return Promise.resolve(new Response(JSON.stringify({ started: true, updating: true }), { status: 200, headers: { "Content-Type": "application/json" } }));
      }
      if (url.indexOf("/api/status") === 0) {
        window.__sim.statusCalls++;
        polls++;
        const updating = window.__sim.refreshCalls > 0 && polls <= 2; // 前两次轮询「更新中」，之后「完成」
        return Promise.resolve(new Response(JSON.stringify({
          updating: updating, lastUpdate: ${JSON.stringify(NEW_STAMP)}, lastResult: "ok", lastError: "", counts: {}
        }), { status: 200, headers: { "Content-Type": "application/json" } }));
      }
      if (url.indexOf("/api/ranking") === 0) {
        window.__sim.rankingCalls++;
        return orig(input, init).then(r => r.json()).then(j => {
          if (window.__sim.refreshCalls > 0) j.meta.lastUpdate = ${JSON.stringify(NEW_STAMP)}; // 模拟更新后数据时间推进
          return new Response(JSON.stringify(j), { status: 200, headers: { "Content-Type": "application/json" } });
        });
      }
      return orig(input, init);
    };
  })();`
});
await send("Page.navigate", { url: BASE });
await waitFor(`(() => { const c = document.querySelector('.demo-chip'); return c && c.textContent.trim() === "实时数据" && document.querySelectorAll('#rankList .card').length === 20; })()`, 8000);
await sleep(250);

console.log("\n[1] 点击「立即更新」前的初始状态");
let m = await evaluate(`({
  chip: document.querySelector('.demo-chip').textContent.trim(),
  tabs: document.querySelectorAll('#boardRail .board-tab').length,
  cards: document.querySelectorAll('#rankList .card').length,
  first: document.querySelector('#rankList .card .repo-owner').textContent + '/' + document.querySelector('#rankList .card .repo-name').textContent,
  last: document.querySelector('#lastUpdate').textContent.trim(),
  sim: window.__sim
})`);
ok(m.chip === "实时数据" && m.tabs === 13 && m.cards === 20, "页面已加载实时数据（13 榜 / 20 条）", JSON.stringify({ chip: m.chip, tabs: m.tabs, cards: m.cards }));
ok(m.first === real.rankings.daily[0].id, "首张卡片为接口日榜第 1 名", m.first);
const beforeLast = m.last;

console.log("\n[2] 点击「立即更新」：加载态 → 轮询 → 完成提示");
await evaluate(`document.querySelector('#refreshBtn').click()`);
await sleep(250);
m = await evaluate(`({ loading: document.querySelector('#refreshBtn').classList.contains('is-loading'), busy: document.querySelector('#refreshBtn').getAttribute('aria-busy'), sim: JSON.parse(JSON.stringify(window.__sim)) })`);
ok(m.loading === true && m.busy === "true", "按钮进入加载态（is-loading + aria-busy）", JSON.stringify(m));
ok(m.sim.refreshCalls === 1, "已 POST /api/refresh", JSON.stringify(m.sim));
await shot("live-refreshing.png");

const finished = await waitFor(`!document.querySelector('#refreshBtn').classList.contains('is-loading')`, 15000);
await sleep(450);
m = await evaluate(`({
  toast: document.querySelector('.toast')?.innerText.replace(/\\s+/g, ' ') || '',
  loading: document.querySelector('#refreshBtn').classList.contains('is-loading'),
  busy: document.querySelector('#refreshBtn').getAttribute('aria-busy'),
  last: document.querySelector('#lastUpdate').textContent.trim(),
  chip: document.querySelector('.demo-chip').textContent.trim(),
  cards: document.querySelectorAll('#rankList .card').length,
  first: document.querySelector('#rankList .card .repo-owner').textContent + '/' + document.querySelector('#rankList .card .repo-name').textContent,
  sim: JSON.parse(JSON.stringify(window.__sim))
})`);
ok(finished === true && m.loading === false && m.busy === null, "轮询结束后按钮恢复正常态", JSON.stringify({ loading: m.loading, busy: m.busy }));
ok(m.sim.statusCalls >= 3, "按 2.2 秒间隔轮询 /api/status 直到 updating=false", JSON.stringify(m.sim));
ok(m.sim.rankingCalls >= 2, "完成后重新拉取 /api/ranking", JSON.stringify(m.sim));
ok(m.toast.includes("榜单已更新（GitHub 实时数据）"), "顶部提示「榜单已更新（GitHub 实时数据）」", m.toast);
ok(m.last === "2026-12-17 15:30" && m.last !== beforeLast, "顶部「上次更新」刷新为服务端新时间", `${beforeLast} -> ${m.last}`);
ok(m.chip === "实时数据" && m.cards === 20 && m.first === real.rankings.daily[0].id, "刷新后仍为实时数据、20 条卡片、首张为日榜第 1 名");
await shot("live-refreshed.png");

ws.close();
chrome.kill("SIGTERM");
console.log(`\n${failures ? "FAILURES: " + failures : "ALL REFRESH-UI CHECKS PASSED"}`);
process.exit(failures ? 1 : 0);
