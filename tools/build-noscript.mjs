/*
 * 生成 index.html 中 <noscript> 的日榜 Top 20 静态快照。
 * 用法：node tools/build-noscript.mjs
 * 说明：数据更新后重跑一次，保证无 JS 时也能读到完整榜单内容。
 */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dataFile = path.join(root, "assets/data.js");
const htmlFile = path.join(root, "index.html");

const sandbox = { window: {} };
vm.runInNewContext(fs.readFileSync(dataFile, "utf8"), sandbox);
const D = sandbox.window.AIHN_DATA;

const esc = (s) =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const fmtNum = (n) => (n >= 1000 ? `${Math.round(n / 100) / 10}k`.replace(".0k", "k") : String(n));

const rows = D.rankings.daily
  .map((r, i) => {
    const p = D.projects[r.id];
    return (
      `            <li>` +
      `<span class="ns-rank">#${i + 1}</span>` +
      `<div><p class="ns-name">${esc(r.id)}</p><p class="ns-desc">${esc(p.desc)}</p></div>` +
      `<span class="ns-stat">本周期 +${fmtNum(r.growth)} · 总 ${fmtNum(p.stars)}</span>` +
      `</li>`
    );
  })
  .join("\n");

const block = `<noscript>
        <div class="noscript">
          <p class="noscript-note">本工具是交互式榜单，需要启用 JavaScript 才能使用筛选、搜索与收藏功能。以下为日榜 Top 20 的静态快照：</p>
          <ol class="noscript-list">
${rows}
          </ol>
        </div>
      </noscript>`;

const html = fs.readFileSync(htmlFile, "utf8");
const re = /<!-- NOSCRIPT_START -->[\s\S]*?<!-- NOSCRIPT_END -->/;
if (!re.test(html)) {
  console.error("未找到 NOSCRIPT_START / NOSCRIPT_END 标记");
  process.exit(1);
}
fs.writeFileSync(htmlFile, html.replace(re, `<!-- NOSCRIPT_START -->\n      ${block}\n      <!-- NOSCRIPT_END -->`), "utf8");
console.log("noscript 静态快照已写入 index.html：", D.rankings.daily.length, "条");
