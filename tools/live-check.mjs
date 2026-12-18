/*
 * 真实数据模式自检：验证 FastAPI 后端接口 + 前端连上后端后的表现，并跑一次「立即更新」全流程。
 * 用法：先启动后端 http://127.0.0.1:8000（.venv/bin/python -m uvicorn backend.main:app --port 8000），
 *      再 node tools/live-check.mjs [--skip-refresh]
 * 输出：/tmp/aihn-shots/live-*.png 与终端断言结果
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const PORT = 9334;
const SERVER = "http://127.0.0.1:8000";
const BASE = SERVER + "/";
const OUT = "/tmp/aihn-shots";
const SKIP_REFRESH = process.argv.includes("--skip-refresh");
fs.mkdirSync(OUT, { recursive: true });
fs.rmSync("/tmp/aihn-live-cdp-profile", { recursive: true, force: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
const ok = (cond, msg, extra = "") => {
  console.log(`${cond ? "  PASS" : "  FAIL"}  ${msg}${extra ? "  -> " + extra : ""}`);
  if (!cond) failures++;
};

/* ============ 1. 接口层 ============ */
console.log("\n[1] 接口层 /api/status /api/ranking");
let status = await (await fetch(SERVER + "/api/status")).json();
ok(status.updating === false && status.lastResult === "ok", "服务空闲且上次更新成功", JSON.stringify({ updating: status.updating, lastResult: status.lastResult }));
ok(status.llmEnabled === true && status.githubTokenEnabled === true, "LLM 与 GitHub Token 均已配置");
ok(status.counts.total > 300 && status.counts.ai > 100, "候选池与 AI 判定来自真实抓取", JSON.stringify(status.counts));

const payload = await (await fetch(SERVER + "/api/ranking")).json();
const boardIds = ["daily", "weekly", "monthly", "rising", "newstar", "agent", "multimodal", "productivity", "devtools", "inference", "gaming", "rag", "learning"];
const RATE_BOARDS = ["rising", "newstar"];
ok(payload.meta.demo === false && !!payload.meta.lastUpdate, "meta.demo=false，带真实 lastUpdate", payload.meta.lastUpdate);
ok(payload.boards.length === 13 && JSON.stringify(payload.boards.map((b) => b.id)) === JSON.stringify(boardIds), "13 个平级一级榜单（日 / 周 / 月 / 上升最快 / 新星榜 + 8 个分类榜）");
ok(status.boards.length === 13, "status 返回 13 个 boardId");

const allRanked = new Set();
for (const bid of boardIds) {
  const rows = payload.rankings[bid] || [];
  ok(rows.length === 20, `${bid} 榜 20 条`, rows.length);
  if (RATE_BOARDS.includes(bid)) {
    ok(rows.every((r) => r.growth > 0), `${bid} 榜涨星（近 7 天新增）均为正数`);
  } else {
    ok(rows.every((r, i) => i === 0 || rows[i - 1].growth >= r.growth), `${bid} 榜按本榜涨星降序`);
    ok(rows.every((r) => r.growth > 0), `${bid} 榜涨星均为正数`);
  }
  ok(rows.every((r) => payload.projects[r.id]), `${bid} 榜项目均在 projects 中`);
  ok(rows.every((r) => r.delta === null || Number.isInteger(r.delta)), `${bid} 榜 delta 为 null（新）或整数`);
  rows.forEach((r) => allRanked.add(r.id));
  if (!["daily", "weekly", "monthly", ...RATE_BOARDS].includes(bid)) {
    ok(rows.every((r) => payload.projects[r.id].category === bid), `${bid} 榜项目主分类均属于本分类`);
  }
}
console.log(`  入榜去重项目数: ${allRanked.size}`);

/* 「上升最快」榜专项 */
const rising = payload.rankings.rising;
ok(payload.boards.find((b) => b.id === "rising").metric === "rate" && payload.boards.find((b) => b.id === "newstar").metric === "rate", "「上升最快」「新星榜」meta 标明 metric=rate");
ok(payload.boards.filter((b) => b.metric === "rate").map((b) => b.id).join(",") === "rising,newstar", "只有这两个榜 metric=rate，其余均为 growth");
for (const bid of RATE_BOARDS) {
  const rows = payload.rankings[bid];
  ok(rows.every((r) => typeof r.rate === "number" && r.rate > 0), `${bid} 每条带 rate（7 天涨速）`);
  ok(rows.every((r, i) => i === 0 || rows[i - 1].rate >= r.rate - 1e-12), `${bid} 按 rate 降序`);
  ok(rows.every((r) => Math.abs(r.rate - Math.round(r.growth / Math.max(payload.projects[r.id].stars - r.growth, 100) * 10000) / 10000) < 1e-9), `${bid} rate = 近 7 天新增 ÷ max(7 天前总 Star, 100)（四舍五入 4 位）`);
}
ok(rising.every((r) => payload.projects[r.id].stars - r.growth >= 500 && r.growth >= 100), "上升最快入选门槛：7 天前总 Star ≥ 500 且近 7 天新增 ≥ 100");
ok(rising[0].growth < rising[19].growth || rising[0].rate > rising[19].rate, "排名依据是涨速而非绝对涨星（与按涨星排序不同）", `${rising[0].id} +${Math.round(rising[0].rate * 100)}% vs ${rising[19].id} +${Math.round(rising[19].rate * 100)}%`);
const rTop = payload.projects[rising[0].id];
console.log(`  上升最快第 1：${rising[0].id} +${Math.round(rising[0].rate * 100)}%（7 天 +${rising[0].growth}，总 Star ${rTop.stars}）`);

/* 「新星榜」专项：创建时间、总 Star、涨速门槛 */
const newstar = payload.rankings.newstar;
const cutoff = new Date(Date.now() + 8 * 3600 * 1000 - 90 * 86400 * 1000).toISOString().slice(0, 10);
ok(newstar.every((r) => r.growth >= 50), "新星榜门槛：近 7 天新增 ≥ 50");
ok(newstar.every((r) => payload.projects[r.id].stars < 5000), "新星榜门槛：总 Star < 5000");
ok(newstar.every((r) => payload.projects[r.id].created && payload.projects[r.id].created >= cutoff), "新星榜门槛：创建于近 90 天内", `cutoff=${cutoff} oldest=${newstar.map((r) => payload.projects[r.id].created).sort()[0]}`);
ok(!newstar.some((r) => payload.rankings.weekly.slice(0, 5).some((w) => w.id === r.id)), "新星榜与周榜头部明显不同（更偏新兴小项目）", newstar[0].id);

/* 日 / 周 / 月 跨榜互斥：周榜剔除日榜，月榜剔除日榜+周榜，不足顺延补位 */
const dailyIds = new Set(payload.rankings.daily.map((r) => r.id));
const weeklyIds = new Set(payload.rankings.weekly.map((r) => r.id));
const monthlyIds = new Set(payload.rankings.monthly.map((r) => r.id));
ok(payload.rankings.weekly.every((r) => !dailyIds.has(r.id)), "周榜不含当日日榜已上榜项目（0 重合）");
ok(payload.rankings.monthly.every((r) => !dailyIds.has(r.id) && !weeklyIds.has(r.id)), "月榜不含日榜与周榜已上榜项目（0 重合）");
ok(new Set([...dailyIds, ...weeklyIds, ...monthlyIds]).size === dailyIds.size + weeklyIds.size + monthlyIds.size, "日/周/月三榜合计无重复项目", `${new Set([...dailyIds, ...weeklyIds, ...monthlyIds]).size} 个不同项目`);
ok(payload.rankings.daily.length === 20 && payload.rankings.weekly.length === 20 && payload.rankings.monthly.length === 20, "三榜剔除后仍保持 20 条满额（不足顺延补位）");
ok(payload.boards.find((b) => b.id === "weekly").note && payload.boards.find((b) => b.id === "monthly").note, "周榜/月榜 meta 带剔除说明 note，页面可见");
const nTop = payload.projects[newstar[0].id];
console.log(`  新星榜第 1：${newstar[0].id} +${Math.round(newstar[0].rate * 100)}%（7 天 +${newstar[0].growth}，总 Star ${nTop.stars}，创建于 ${nTop.created}）`);

/* 中文摘要 / 标签 / 真实元数据 */
const entries = Object.entries(payload.projects);
const zh = /[\u4e00-\u9fff]/;
ok(entries.every(([, p]) => zh.test(p.desc) && p.desc.length >= 80 && p.desc.length <= 160), "全部项目简介为 80–160 字的中文简介（详细易懂版）", entries.filter(([, p]) => p.desc.length < 80 || p.desc.length > 160).slice(0, 3).map(([k, p]) => k + ":" + p.desc.length));
ok(entries.every(([, p]) => p.tags.length === 3 && p.tags.every((t) => t.length >= 1 && t.length <= 16) && p.tags.some((t) => zh.test(t))), "全部项目有 3 个标签（不全为英文，且无被截断的半截词）");
ok(entries.every(([, p]) => typeof p.descEn === "string" && p.stars > 0 && /^\d{4}-\d{2}-\d{2}T/.test(p.updated)), "保留英文原简介字段、总 Star 与最近推送时间");
ok(entries.filter(([, p]) => p.descEn).length >= entries.length - 5, "英文原简介绝大多数非空（极少数仓库 GitHub 上本就没填 description）", entries.filter(([, p]) => !p.descEn).length + " 个为空");
ok(entries.filter(([, p]) => Array.isArray(p.spark) && p.spark.length === 7 && p.spark.some((n) => n > 0)).length >= Math.floor(entries.length * 0.8), "八成以上项目带非零 7 日柱数据");
ok(entries.every(([, p]) => /^\d{4}-\d{2}-\d{2}$/.test(p.created || "")), "每个项目带创建日期 created");
ok(entries.length === payload.meta.libraryCount && entries.length > 500, `全库 AI 项目全部进入 payload（${entries.length} 个，meta.libraryCount 一致）`);

/* 7 天迷你柱状图数据 */
const sparkBad = entries.filter(([, p]) => p.spark && (p.spark.length !== 7 || p.spark.some((n) => !Number.isInteger(n) || n < 0)));
ok(sparkBad.length === 0, "带 spark 的项目都是 7 个非负整数（旧→新）", sparkBad.slice(0, 3).map(([k]) => k));
const topDaily = payload.rankings.daily[0];
const topDailyP = payload.projects[topDaily.id];
ok(Array.isArray(topDailyP.spark) && topDailyP.spark.length === 7 && topDailyP.spark[6] === topDaily.growth, "日榜第 1 的柱状图末柱 = 当日新增（与涨星一致）", `${JSON.stringify(topDailyP.spark)} vs +${topDaily.growth}`);
const topWeeklyP = payload.projects[payload.rankings.weekly[0].id];
ok(Array.isArray(topWeeklyP.spark) && topWeeklyP.spark.reduce((a, b) => a + b, 0) === payload.rankings.weekly[0].growth, "周榜第 1 的 7 柱之和 = 近 7 天新增", `${topWeeklyP.spark.reduce((a, b) => a + b, 0)} vs +${payload.rankings.weekly[0].growth}`);

/* 可玩性特征 */
ok(payload.features && payload.features.keys.join(",") === "demo,local,free,ext,app,zh", "payload 带 6 个可玩性特征目录");
const featKeys = new Set(payload.features.keys);
const featRanked = [...allRanked].filter((id) => payload.projects[id].feat);
ok(status.counts.features >= allRanked.size, `入榜项目都做过可玩性特征提取（已提取 ${status.counts.features} 个）`);
ok(featRanked.length >= Math.floor(allRanked.size * 0.6), `多数入榜项目至少命中 1 个可玩性特征（${featRanked.length}/${allRanked.size}）`);
ok(entries.every(([, p]) => !p.feat || p.feat.every((k) => featKeys.has(k))), "项目 feat 只包含 6 个已知 key");
const featTotals = {};
for (const [, p] of entries) for (const k of p.feat || []) featTotals[k] = (featTotals[k] || 0) + 1;
console.log("  可玩性特征覆盖:", JSON.stringify(featTotals));
ok(["demo", "local", "free"].every((k) => (featTotals[k] || 0) >= 5), "「有 Demo / 本地可跑 / 免 API Key」都有足够的项目可供筛选", JSON.stringify(featTotals));

/* 变化播报 */
ok(payload.changes && setEq(Object.keys(payload.changes), boardIds), "变化播报覆盖全部 13 个榜单");
function setEq(a, b) { return a.length === b.length && a.every((x) => b.includes(x)); }
for (const bid of ["daily", "newstar", "rag"]) {
  const c = payload.changes[bid];
  ok(c && c.total === payload.rankings[bid].length && c.new === payload.rankings[bid].filter((r) => r.delta === null).length && typeof c.dropped === "number" && c.prevCount >= 0, `${bid} 变化播报字段自洽（new/dropped/prevCount/total）`, JSON.stringify(c));
}
const dShort = entries.filter(([, p]) => p.desc.length < 95).map(([k, p]) => k + ":" + p.desc.length);
console.log("  简介字数范围:", Math.min(...entries.map(([, p]) => p.desc.length)), "-", Math.max(...entries.map(([, p]) => p.desc.length)), dShort.length ? "偏短: " + dShort.slice(0, 8).join(",") : "");

/* 真实性抽查：拿 GitHub API 当前 Star 对照（允许抓取后继续增长） */
console.log("\n[2] 真实性抽查：与 GitHub API 当前 Star 对比");
const topNames = [...new Set(payload.rankings.weekly.slice(0, 8).map((r) => r.id))].slice(0, 4);
for (const name of topNames) {
  try {
    const r = await fetch("https://api.github.com/repos/" + name, { headers: { "User-Agent": "aihn-live-check", Accept: "application/vnd.github+json" } });
    const j = await r.json();
    const ours = payload.projects[name].stars;
    const live = j.stargazers_count;
    if (r.status !== 200 || typeof live !== "number") {
      console.log(`  SKIP  GitHub API 未返回数据（${r.status} ${j.message || ""}）：${name}`);
    } else {
      ok(live >= ours && live - ours < 3000, `${name}：页面 ${ours} vs GitHub 实时 ${live}`, live - ours + " 差");
    }
    await sleep(250);
  } catch (e) {
    console.log("  SKIP  GitHub API 抽查失败:", name, String(e));
  }
}

/* ============ 3. 浏览器（连后端） ============ */
const chrome = spawn(CHROME, [
  "--headless=new", "--no-sandbox", "--disable-gpu", "--hide-scrollbars",
  `--remote-debugging-port=${PORT}`, "--user-data-dir=/tmp/aihn-live-cdp-profile",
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
    const timer = setTimeout(() => {
      if (pending.has(id)) {
        pending.delete(id);
        reject(new Error("CDP 调用超时: " + method));
      }
    }, 60000);
    pending.set(id, {
      resolve: (v) => { clearTimeout(timer); resolve(v); },
      reject: (e) => { clearTimeout(timer); reject(e); }
    });
  });
}
async function evaluate(expr) {
  const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error("eval error: " + JSON.stringify(r.exceptionDetails.exception?.description || r.exceptionDetails.text));
  return r.result.value;
}
async function waitFor(expr, timeout = 6000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    try { if (await evaluate(expr)) return true; } catch (e) {}
    await sleep(100);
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
async function goto(url, settle = 900) {
  await send("Page.navigate", { url: "about:blank" });
  await sleep(120);
  await send("Page.navigate", { url });
  await waitFor("document.readyState === 'complete' && location.href !== 'about:blank'", 8000);
  await sleep(settle);
}
const clickBoard = async (id) => {
  await evaluate(`document.querySelector('#boardRail .board-tab[data-board="${id}"]').click()`);
  await sleep(500);
};
await send("Page.enable");
await send("Runtime.enable");
await send("Log.enable");

console.log("\n[3] 浏览器：打开首页即切到实时数据");
await setViewport(1440, 900, false);
await goto(BASE, 300);
await waitFor(`(() => { const c = document.querySelector('.demo-chip'); return c && c.textContent.trim() === "实时数据"; })()`, 8000);
await sleep(300);
let m = await evaluate(`(() => {
  const chip = document.querySelector('.demo-chip');
  const cards = [...document.querySelectorAll('#rankList .card')];
  return {
    chip: chip.textContent.trim(), live: chip.classList.contains('is-live'),
    chipTitle: chip.title,
    cards: cards.length,
    first: cards[0] ? cards[0].querySelector('.repo-owner').textContent + '/' + cards[0].querySelector('.repo-name').textContent : '',
    growth: cards[0] ? cards[0].querySelector('.growth').textContent : '',
    title: document.querySelector('#listTitle').textContent,
    meta: document.querySelector('#listMeta').textContent,
    lastUpdate: document.querySelector('#lastUpdate').textContent,
    tabs: document.querySelectorAll('#boardRail .board-tab').length,
    demoNote: document.querySelector('#sourceDemo').hidden, liveNote: document.querySelector('#sourceLive').hidden,
    cache: !!localStorage.getItem('aihn-cache-v1'),
    footerMeta: document.querySelector('.footer-meta').textContent
  };
})()`);
ok(m.chip === "实时数据" && m.live === true, "右上角标签变为「实时数据」（蓝色样式）", JSON.stringify({ chip: m.chip, live: m.live }));
ok(m.chipTitle.includes("GitHub Trending") && m.chipTitle.includes("DeepSeek"), "标签悬停说明写清了数据来源");
ok(m.cards === 20 && m.title === "日榜 · Top 20", "日榜渲染 20 张卡片");
ok(m.first === payload.rankings.daily[0].id, "首张卡片是接口返回的第 1 名", m.first);
ok(m.growth.startsWith("+"), "首张卡片涨星为真实正数", m.growth);
ok(m.meta.includes("20 个项目") && m.meta.includes("个新上榜"), "列表头信息随真实数据更新", m.meta);
ok(m.lastUpdate.trim() === payload.meta.lastUpdate.slice(0, 16).replace("T", " "), "顶部「上次更新」= 服务端 lastUpdate", m.lastUpdate);
ok(m.tabs === 13, "13 个一级榜单标签");
ok(m.demoNote === true && m.liveNote === false, "页脚切换为实时数据说明");
ok(m.cache === true, "接口数据写入 localStorage 缓存");
ok(m.footerMeta.includes("FastAPI"), "页脚版本标为 FastAPI + SQLite", m.footerMeta);
await shot("live-desktop-daily.png");
await shot("live-desktop-daily-full.png", true);

console.log("\n[4] 浏览器：切换分类榜 / 搜索 / 深色 / 移动端");
await clickBoard("gaming");
m = await evaluate(`(() => {
  const cards = [...document.querySelectorAll('#rankList .card')];
  return {
    title: document.querySelector('#listTitle').textContent,
    cards: cards.length,
    cats: [...new Set(cards.map(c => c.querySelector('.cat-tag').textContent))],
    first: cards[0].querySelector('.repo-owner').textContent + '/' + cards[0].querySelector('.repo-name').textContent
  };
})()`);
ok(m.title === "AI 游戏与交互 · Top 20" && m.cards === 20, "切到「AI 游戏与交互」显示该分类 Top 20", m.title);
ok(m.cats.length === 1 && m.cats[0].includes("游戏"), "该榜所有卡片的分类标签都是 AI 游戏与交互", m.cats.join(","));
ok(m.first === payload.rankings.gaming[0].id, "与接口 gaming 榜第 1 名一致", m.first);
await shot("live-desktop-gaming.png");

await clickBoard("rag");
m = await evaluate(`(() => {
  const ids = [...document.querySelectorAll('#rankList .repo-name')].map(e => e.textContent);
  return { n: ids.length, top: ids[0] };
})()`);
ok(m.n === 20 && payload.rankings.rag[0].id.endsWith(m.top), "切到「知识库/RAG」显示真实该分类榜", m.top);

// 「上升最快」榜：卡片主指标为涨速百分比
await clickBoard("rising");
m = await evaluate(`(() => {
  const cards = [...document.querySelectorAll('#rankList .card')];
  const c = cards[0];
  return {
    title: document.querySelector('#listTitle').textContent,
    cards: cards.length,
    first: c.querySelector('.repo-owner').textContent + '/' + c.querySelector('.repo-name').textContent,
    label: c.querySelector('.stat-label').textContent,
    growth: c.querySelector('.growth').textContent,
    growthTitle: c.querySelector('.growth').title,
    total: c.querySelector('.total').textContent,
    allPct: cards.every(x => /^\\+\\d+%$/.test(x.querySelector('.growth').textContent) && x.querySelector('.stat-label').textContent === "7 天涨速")
  };
})()`);
ok(m.title === "上升最快 · Top 20" && m.cards === 20, "切到「上升最快」显示 20 条", m.title);
ok(m.first === payload.rankings.rising[0].id, "与接口 rising 榜第 1 名一致", m.first);
ok(m.allPct === true && m.label === "7 天涨速" && m.growth === "+" + Math.round(rising[0].rate * 100) + "%", "卡片主指标为「7 天涨速 +N%」", JSON.stringify({ label: m.label, growth: m.growth }));
ok(m.growthTitle.includes("7 天涨速") && m.growthTitle.includes("÷"), "涨速悬停说明给出计算口径", m.growthTitle);
ok(m.total.replace(/,/g, "").includes(String(Math.round(rTop.stars / 1000)) ) || m.total.length > 0, "总 Star 照常显示", m.total);
await shot("live-desktop-rising.png");

// 在上升最快榜收藏 → 收藏夹里仍按 7 天涨速展示
await evaluate(`document.querySelector('#rankList .fav-btn').click()`);
await sleep(350);
await evaluate(`document.querySelector('.main-tab[data-view="fav"]').click()`);
await sleep(500);
m = await evaluate(`(() => {
  const c = document.querySelector('#rankList .card');
  return { label: c ? c.querySelector('.stat-label').textContent : '', growth: c ? c.querySelector('.growth').textContent : '', n: document.querySelectorAll('#rankList .card').length };
})()`);
ok(m.n === 1 && m.label === "7 天涨速" && m.growth === "+" + Math.round(rising[0].rate * 100) + "%", "收藏夹里该收藏仍显示来源榜的「7 天涨速」", JSON.stringify(m));
await evaluate(`document.querySelector('#rankList .fav-btn').click()`);
await sleep(300);
await evaluate(`document.querySelector('.main-tab[data-view="rank"]').click()`);
await sleep(450);

// 新星榜：按涨速百分比展示
await clickBoard("newstar");
m = await evaluate(`(() => {
  const cards = [...document.querySelectorAll('#rankList .card')];
  const c = cards[0];
  return {
    title: document.querySelector('#listTitle').textContent,
    cards: cards.length,
    first: c ? c.querySelector('.repo-owner').textContent + '/' + c.querySelector('.repo-name').textContent : '',
    allPct: cards.length === 20 && cards.every(x => /^\\+\\d+%$/.test(x.querySelector('.growth').textContent) && x.querySelector('.stat-label').textContent === "7 天涨速")
  };
})()`);
ok(m.title === "新星榜 · Top 20" && m.cards === 20, "切到「新星榜」显示 20 条", m.title);
ok(m.first === payload.rankings.newstar[0].id, "与接口 newstar 榜第 1 名一致", m.first);
ok(m.allPct === true, "新星榜卡片主指标为「7 天涨速 +N%」");
await shot("live-desktop-newstar.png");

// 回到日榜：柱状图、变化播报、可玩性筛选、全库搜索、随机逛逛
await clickBoard("daily");
m = await evaluate(`(() => {
  const cards = [...document.querySelectorAll('#rankList .card')];
  return {
    sparks: cards.filter(c => c.querySelectorAll('.spark i').length === 7).length,
    briefVisible: !document.querySelector('#briefBar').hidden,
    briefText: document.querySelector('#briefBar').innerText.replace(/\\s+/g, ' '),
    featChips: [...document.querySelectorAll('#featFilter .feat-chip')].map(e => e.textContent.replace(/\\d+$/, '')),
    featVisible: !document.querySelector('#featFilter').hidden,
    badges: cards.filter(c => c.querySelectorAll('.feat-badge').length > 0).length,
    fixBtns: cards.filter(c => c.querySelector('.cat-fix-btn')).length
  };
})()`);
ok(m.sparks === 20, "日榜 20 张卡片都有 7 根迷你柱状图", m.sparks);
ok(m.briefVisible && m.briefText.includes("本榜变化"), "榜单变化播报条可见", m.briefText.slice(0, 80));
ok(m.featVisible && m.featChips.length === 6, "可玩性筛选行显示 6 个特征胶囊", m.featChips.join(","));
ok(m.badges >= 10, "多数卡片带可玩性徽章", m.badges);
ok(m.fixBtns === 0, "卡片不再带分类纠错入口", m.fixBtns);
await shot("live-desktop-features.png");

// 点「本地可跑」特征筛选
await evaluate(`document.querySelector('#featFilter .feat-chip[data-feat="local"]').click()`);
await sleep(350);
m = await evaluate(`(() => {
  const cards = [...document.querySelectorAll('#rankList .card')];
  return { n: cards.length, allBadge: cards.every(c => [...c.querySelectorAll('.feat-badge')].some(b => b.textContent === "本地可跑")), meta: document.querySelector('#listMeta').textContent };
})()`);
ok(m.n >= 1 && m.allBadge === true && m.meta.includes("显示"), "按「本地可跑」筛选：只剩带该徽章的项目", JSON.stringify({ n: m.n, meta: m.meta }));
await evaluate(`document.querySelector('#featFilter .feat-chip[data-feat="local"]').click()`);
await sleep(300);

// 全库搜索
await evaluate(`document.querySelector('#libToggle').click()`);
await sleep(500);
m = await evaluate(`(() => ({
  title: document.querySelector('#listTitle').textContent,
  cards: document.querySelectorAll('#rankList .card').length,
  label: document.querySelector('#rankList .stat-label')?.textContent,
  delta: document.querySelectorAll('#rankList .delta').length,
  meta: document.querySelector('#listMeta').textContent
}))()`);
ok(m.title === `全库搜索 · ${payload.meta.libraryCount} 个 AI 项目` && m.cards === 100, "全库搜索：标题显示全库项目数，最多渲染前 100 条", JSON.stringify({ title: m.title, cards: m.cards }));
ok(m.label === "近 7 天新增" && m.delta === 0, "全库搜索卡片不显示升降、指标为「近 7 天新增」");
const libKw = payload.projects[payload.rankings.agent[0].id].tags[0].slice(0, 2);
await evaluate(`(() => { const i = document.querySelector('#searchInput'); i.value = ${JSON.stringify(libKw)}; i.dispatchEvent(new Event('input', {bubbles:true})); })()`);
await sleep(450);
m = await evaluate(`({ cards: document.querySelectorAll('#rankList .card').length, meta: document.querySelector('#listMeta').textContent })`);
ok(m.cards >= 1 && m.meta.includes("匹配"), `全库内搜索「${libKw}」有结果`, m.meta);
await evaluate(`document.querySelector('#searchClear').click()`);
await sleep(250);
await evaluate(`document.querySelector('#libToggle').click()`);
await sleep(450);
ok(await evaluate(`document.querySelector('#listTitle').textContent === "日榜 · Top 20" && document.querySelectorAll('#rankList .card').length === 20`), "关闭全库搜索回到日榜");

// 随机逛逛
await evaluate(`document.querySelector('#randomBtn').click()`);
await sleep(350);
m = await evaluate(`(() => ({ open: !document.querySelector('#randomModal').hidden, title: document.querySelector('#randomTitle')?.innerText || '', desc: document.querySelector('#randomBody .modal-desc')?.textContent || '', acts: [...document.querySelectorAll('#randomBody [data-modal-act]')].map(e => e.getAttribute('data-modal-act')) }))()`);
ok(m.open && m.title.includes("/") && m.desc.length > 10 && m.acts.includes("random-again"), "随机逛逛弹层展示随机项目与操作按钮", m.title);
const firstRandom = m.title;
await evaluate(`document.querySelector('#randomBody [data-modal-act="random-again"]').click()`);
await sleep(350);
m = await evaluate(`document.querySelector('#randomTitle')?.innerText || ''`);
ok(m && m !== firstRandom, "「换一个」抽到不同项目", `${firstRandom} -> ${m}`);
await evaluate(`document.querySelector('#randomModal .modal-close').click()`);
await sleep(250);
ok(await evaluate(`document.querySelector('#randomModal').hidden === true`), "关闭随机弹层");

// 搜索框：用当前榜第一名仓库名的一段搜索
await clickBoard("daily");
const kw = payload.rankings.daily[0].id.split("/")[1].slice(0, 5);
await evaluate(`(() => { const s = document.querySelector('#searchInput'); s.value = ${JSON.stringify(kw)}; s.dispatchEvent(new Event('input', {bubbles:true})); })()`);
await sleep(400);
m = await evaluate(`({ cards: document.querySelectorAll('#rankList .card').length, meta: document.querySelector('#listMeta').textContent })`);
ok(m.cards >= 1 && m.meta.includes("显示"), `日榜内搜索「${kw}」命中并更新计数`, m.meta);
await evaluate(`document.querySelector('#searchClear').click()`);
await sleep(250);

// 深色模式
await evaluate(`document.querySelector('#themeBtn').click()`);
await sleep(350);
m = await evaluate(`document.documentElement.getAttribute('data-theme')`);
ok(m === "dark", "深色模式切换正常");
await shot("live-desktop-dark.png");
await evaluate(`document.querySelector('#themeBtn').click()`);
await sleep(250);

// 刷新页面：先秒开缓存，再与后端一致
await goto(BASE, 500);
await waitFor(`(() => { const c = document.querySelector('.demo-chip'); return c && c.textContent.trim() === "实时数据"; })()`, 6000);
await sleep(250);
m = await evaluate(`({ chip: document.querySelector('.demo-chip').textContent.trim(), cards: document.querySelectorAll('#rankList .card').length, cached: localStorage.getItem('aihn-cache-v1') ? JSON.parse(localStorage.getItem('aihn-cache-v1')).meta.demo === false : false })`);
ok(m.chip === "实时数据" && m.cards === 20 && m.cached === true, "刷新页面后仍为实时数据（后端 + 缓存）", JSON.stringify(m));

// 移动端
await setViewport(390, 844, true);
await goto(BASE, 1000);
m = await evaluate(`({ chip: document.querySelector('.demo-chip').textContent.trim(), vw: window.innerWidth, sw: document.documentElement.scrollWidth, cards: document.querySelectorAll('#rankList .card').length })`);
ok(m.chip === "实时数据" && m.sw <= m.vw + 1 && m.cards === 20, "移动端 390 宽：实时数据、20 张卡片、无横向溢出", JSON.stringify(m));
await shot("live-mobile.png");
await setViewport(1440, 900, false);

/* ============ 4. 服务端真实更新（直接调接口，不依赖浏览器存活） ============ */
/* 说明：本机测试环境下无头 Chrome 约 30 秒就会被环境回收，所以「真实抓取一次」改为
   由本脚本直接 POST /api/refresh 并轮询完成；浏览器里点「立即更新」的完整交互
   （加载态 → 轮询 → 提示 → 刷新视图）由 tools/refresh-ui-check.mjs 用打桩接口快速验证。 */
if (!SKIP_REFRESH) {
  console.log("\n[5] 服务端真实更新：POST /api/refresh → 轮询完成 → 校验新快照");
  const before = payload.meta.lastUpdate;
  ws.close();
  chrome.kill("SIGTERM");
  const post = await (await fetch(SERVER + "/api/refresh", { method: "POST" })).json();
  ok(post.started === true || post.updating === true, "刷新接口已受理", JSON.stringify(post));
  status = await (await fetch(SERVER + "/api/status")).json();
  ok(status.updating === true && !!status.progress.detail, "后台已开始真实更新", JSON.stringify(status.progress));

  const deadline = Date.now() + 12 * 60 * 1000;
  let done = null;
  while (Date.now() < deadline) {
    await sleep(5000);
    status = await (await fetch(SERVER + "/api/status")).json();
    process.stdout.write(`    …${status.updating ? "更新中 " + (status.progress.detail || status.progress.stage) : "完成"}   \r`);
    if (!status.updating) { done = status; break; }
  }
  console.log("");
  ok(!!done && done.lastResult === "ok", "后台更新成功完成", done ? done.lastUpdate + " · " + done.lastSummary : "超时");
  ok(!!done && done.lastUpdate !== before, "lastUpdate 已推进", `${before} -> ${done && done.lastUpdate}`);

  const payload2 = await (await fetch(SERVER + "/api/ranking")).json();
  ok(payload2.meta.lastUpdate === done.lastUpdate, "ranking.lastUpdate 与 status 一致", payload2.meta.lastUpdate);
  ok(JSON.stringify(payload2.boards.map((b) => b.id)) === JSON.stringify(boardIds), "更新后仍是 13 个榜单");
  ok(boardIds.every((b) => payload2.rankings[b].length === 20), "更新后 13 个榜单各 20 条");
  ok(JSON.stringify(Object.keys(payload2.projects)) === JSON.stringify(Object.keys(payload.projects)), "二次更新复用摘要/分类缓存：入榜项目集合保持一致", Object.keys(payload2.projects).length + " 个");
  ok(payload2.rankings.rising.every((r, i) => i === 0 || payload2.rankings.rising[i - 1].rate >= r.rate - 1e-12), "更新后「上升最快」仍按涨速降序");
  ok(payload2.rankings.rising.every((r) => payload2.projects[r.id].stars - r.growth >= 500 && r.growth >= 100), "更新后「上升最快」仍满足入选门槛");
  ok(payload2.rankings.newstar.every((r, i) => i === 0 || payload2.rankings.newstar[i - 1].rate >= r.rate - 1e-12), "更新后「新星榜」仍按涨速降序");
  ok(payload2.rankings.newstar.every((r) => payload2.projects[r.id].stars < 5000 && r.growth >= 50), "更新后「新星榜」仍满足门槛");
  ok(Object.values(payload2.projects).filter((p) => Array.isArray(p.spark) && p.spark.length === 7).length >= boardIds.length * 15, "更新后项目普遍带 7 日柱数据");
  ok((status.counts.features || 0) >= 140, "更新后可玩性特征已覆盖入榜项目", status.counts.features);
} else {
  console.log("\n[5] 已跳过服务端真实更新（--skip-refresh）");
}

ws.close();
chrome.kill("SIGTERM");
console.log(`\n${failures ? "FAILURES: " + failures : "ALL LIVE CHECKS PASSED"}`);
process.exit(failures ? 1 : 0);
