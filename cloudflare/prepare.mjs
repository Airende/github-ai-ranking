/**
 * 生成云端静态站点目录 cloudflare/public：
 *   index.html（注入 window.AIHN_CLOUD = true）
 *   assets/*（复制前端资源）
 *   data/ranking.json、data/status.json（从本地 SQLite 导出的真实数据快照）
 *
 * 用法：node cloudflare/prepare.mjs
 */
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const outDir = join(here, "public");

rmSync(outDir, { recursive: true, force: true });
mkdirSync(join(outDir, "assets"), { recursive: true });
mkdirSync(join(outDir, "data"), { recursive: true });

// 1. index.html：注入云端标记
const html = readFileSync(join(root, "index.html"), "utf8");
const marker = '<link rel="stylesheet" href="assets/styles.css">';
if (!html.includes(marker)) throw new Error("index.html 中找不到 styles.css 引用，无法注入云端标记");
const cloudHtml = html.replace(
  marker,
  '<script>window.AIHN_CLOUD = true;</script>\n  ' + marker
);
writeFileSync(join(outDir, "index.html"), cloudHtml);

// 2. 前端资源
for (const f of ["app.js", "styles.css", "data.js"]) {
  cpSync(join(root, "assets", f), join(outDir, "assets", f));
}

// 3. 导出真实数据快照
const venvPython = join(root, ".venv", "bin", "python");
const py = existsSync(venvPython) ? venvPython : "python3";
execFileSync(py, ["-m", "backend.export_cloud", join(outDir, "data")], { cwd: root, stdio: "inherit" });

console.log("云端站点目录已生成：", outDir);
