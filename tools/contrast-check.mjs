/*
 * 可读性（WCAG AA）对比度审计：遍历页面上所有直接含文字的元素，计算文字与背景的对比度。
 * 用法：先启动 http://127.0.0.1:8899，再 node tools/contrast-check.mjs
 */
import { spawn } from "node:child_process";

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const PORT = 9334;
const BASE = process.env.AIHN_BASE || "http://127.0.0.1:8899/index.html";
const LIVE = /:8000\b/.test(BASE);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const chrome = spawn(CHROME, [
  "--headless=new", "--no-sandbox", "--disable-gpu", "--hide-scrollbars",
  `--remote-debugging-port=${PORT}`, "--user-data-dir=/tmp/aihn-contrast-profile",
  "--window-size=1440,900", "--force-device-scale-factor=1", "about:blank"
], { stdio: "ignore" });
import fs from "node:fs";
fs.rmSync("/tmp/aihn-contrast-profile", { recursive: true, force: true });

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
const ws = new WebSocket(await getTarget());
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let seq = 0; const pending = new Map();
ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) { const p = pending.get(msg.id); pending.delete(msg.id); msg.error ? p.reject(new Error(msg.error.message)) : p.resolve(msg.result); }
};
function send(method, params = {}) {
  const id = ++seq; ws.send(JSON.stringify({ id, method, params }));
  return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
}
async function evaluate(expr) {
  const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
}
async function goto(url) {
  await send("Page.navigate", { url: "about:blank" }); await sleep(100);
  await send("Page.navigate", { url });
  for (let i = 0; i < 60; i++) { if (await evaluate("document.readyState === 'complete' && location.href !== 'about:blank'")) break; await sleep(100); }
  await sleep(650);
}

const AUDIT = `(() => {
  function parse(c) {
    const m = c.match(/rgba?\\(([^)]+)\\)/); if (!m) return null;
    const p = m[1].split(",").map(Number);
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
  }
  function over(top, bot) {
    const a = top.a + bot.a * (1 - top.a);
    if (a === 0) return { r: 0, g: 0, b: 0, a: 0 };
    return { r: (top.r * top.a + bot.r * bot.a * (1 - top.a)) / a, g: (top.g * top.a + bot.g * bot.a * (1 - top.a)) / a, b: (top.b * top.a + bot.b * bot.a * (1 - top.a)) / a, a };
  }
  function bgOf(el) {
    const layers = [];
    let n = el;
    while (n && n.nodeType === 1) {
      const cs = getComputedStyle(n);
      const c = parse(cs.backgroundColor);
      if (c && c.a > 0) { layers.push(c); if (c.a >= 0.999) break; }
      n = n.parentElement;
    }
    let base = { r: 255, g: 255, b: 255, a: 1 };
    if (document.documentElement.getAttribute('data-theme') === 'dark') base = { r: 13, g: 17, b: 23, a: 1 };
    for (let i = layers.length - 1; i >= 0; i--) base = over(layers[i], base);
    return base;
  }
  function lum(c) {
    const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
  }
  function ratio(a, b) { const la = lum(a), lb = lum(b); const hi = Math.max(la, lb), lo = Math.min(la, lb); return (hi + 0.05) / (lo + 0.05); }
  const out = [];
  const seen = new Set();
  document.querySelectorAll('body *').forEach((el) => {
    if (el.closest('.sr-only, [hidden], noscript, script, style, svg')) return;
    if (el.closest('.toggle.is-disabled')) return;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') return;
    const hasText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 0);
    if (!hasText) return;
    const fg = parse(cs.color); if (!fg) return;
    const bg = bgOf(el);
    const fgComposed = fg.a < 1 ? over(fg, bg) : fg;
    const ratioV = ratio(fgComposed, bg);
    const size = parseFloat(cs.fontSize), weight = parseInt(cs.fontWeight, 10) || 400;
    const large = size >= 24 || (size >= 18.66 && weight >= 700);
    const need = large ? 3 : 4.5;
    if (ratioV < need) {
      const key = el.tagName + '.' + (typeof el.className === 'string' ? el.className : '') + '|' + cs.color + '|' + Math.round(size);
      if (seen.has(key)) return; seen.add(key);
      out.push({ tag: el.tagName.toLowerCase(), cls: String(el.className || '').slice(0, 40), text: el.textContent.trim().slice(0, 18), color: cs.color, bg: 'rgb(' + Math.round(bg.r) + ',' + Math.round(bg.g) + ',' + Math.round(bg.b) + ')', size: Math.round(size), weight, ratio: +ratioV.toFixed(2) });
    }
  });
  return out;
})()`;

let FAV_SEED = [{id:'microsoft/markitdown', savedAt:'2026-12-17T10:25:00+08:00', note:'文档解析预处理的首选。', board:'daily', growth:790},{id:'comfyanonymous/ComfyUI', savedAt:'2026-12-17T10:20:00+08:00', note:'', board:'multimodal', growth:1520}];
if (LIVE) {
  try {
    const p = await (await fetch(new URL('/api/ranking', BASE))).json();
    const ids = [...new Set([p.rankings.daily[0].id, p.rankings.multimodal[0].id])];
    FAV_SEED = ids.map((id, i) => ({ id, savedAt: '2026-12-17T10:25:00+08:00', note: i === 0 ? '文档解析预处理的首选。' : '', board: i === 0 ? 'daily' : 'multimodal', growth: 790 + i * 500 }));
  } catch (e) { console.log('读取实时榜单失败，使用内置种子:', String(e)); }
}
let totalFail = 0;
for (const [label, theme, hash] of [["浅色 · 排行榜", "light", ""], ["深色 · 排行榜", "dark", ""], ["浅色 · 收藏夹", "light", "#favorites"], ["深色 · 收藏夹", "dark", "#favorites"]]) {
  await goto(BASE);
  await evaluate(`localStorage.setItem('aihn-theme', '${theme}'); localStorage.setItem('aihn-favs-v2', ${JSON.stringify(JSON.stringify(FAV_SEED))})`);
  await goto(BASE + hash);
  const res = await evaluate(AUDIT);
  console.log(`\n[${label}] 低对比度条目：${res.length}`);
  res.forEach((r) => console.log("  ", JSON.stringify(r)));
  totalFail += res.length;
}
if (LIVE) {
  // 额外审计新功能界面：随机发现弹层 / 全库搜索
  await goto(BASE);
  await evaluate(`(() => new Promise((resolve) => { const t0 = Date.now(); (function tick(){ if (document.querySelector('.demo-chip')?.textContent.trim() === '实时数据' || Date.now() - t0 > 6000) resolve(); else setTimeout(tick, 150); })(); }))`);
  await evaluate(`document.querySelector('#randomBtn').click()`);
  await sleep(350);
  let res = await evaluate(AUDIT);
  console.log(`\n[实时 · 随机发现弹层] 低对比度条目：${res.length}`);
  res.forEach((r) => console.log("  ", JSON.stringify(r)));
  totalFail += res.length;
  await evaluate(`document.querySelector('#randomModal .modal-close').click()`);
  await sleep(250);

  await evaluate(`document.querySelector('#libToggle').click()`);
  await sleep(600);
  res = await evaluate(AUDIT);
  console.log(`\n[实时 · 全库搜索] 低对比度条目：${res.length}`);
  res.forEach((r) => console.log("  ", JSON.stringify(r)));
  totalFail += res.length;
  await evaluate(`document.querySelector('#libToggle').click()`);
  await sleep(450);

}

ws.close(); chrome.kill("SIGTERM");
console.log("\n" + (totalFail === 0 ? "CONTRAST AUDIT PASSED" : `CONTRAST ISSUES: ${totalFail}`));
process.exit(0);
