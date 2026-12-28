# AI GitHub 涨星榜

面向 AI 领域的 GitHub 涨星排行榜：**13 个平级的一级榜单**（日榜 / 周榜 / 月榜 / 上升最快 / 新星榜 + 8 个 AI 分类榜），每个榜单独立的 Top 20、独立的周期快照（排名升降 / 新上榜）、DeepSeek 中文简介、搜索筛选与收藏夹（收藏时可顺手写备注，记录打算用它来干嘛）。

除榜单外还有一组「找好玩项目」的能力：**全库搜索**（在全部 AI 项目里搜，不限当前榜）、**可玩性徽章**（有 Demo / 本地可跑 / 免 API Key / 扩展·MCP / 完整应用 / 支持中文，由 DeepSeek 读 README 打标，直接展示在卡片上）、**7 天迷你柱状图**（看是今天刚爆还是连续热了一周）、**本榜变化播报**、**随机逛逛**、**一键复制仓库地址**（卡片项目名旁的复制图标，复制 `https://github.com/owner/repo.git`，与 GitHub 仓库页 Code → HTTPS 框内一致，可直接 `git clone`）、**URL 记住当前榜单**（`#board=xxx` 可分享）。

## 快速开始

```bash
cd /Users/google/Desktop/github排行榜
uv venv .venv --python 3.13
uv pip install --python .venv/bin/python -r requirements.txt

cp .env.example .env        # 填入 GITHUB_TOKEN 与 LLM_API_KEY

# 首次采集真实数据（约 4–7 分钟：Trending + Search + Star 历史 + DeepSeek 摘要）
.venv/bin/python -m backend.update

# 启动服务（前端 + API 同一端口）
.venv/bin/python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

浏览器打开 <http://127.0.0.1:8000/>。也可以直接双击 `index.html`（没有后端时自动退回内置演示数据，标签显示「演示数据」）。

## 云端部署（Cloudflare Workers + D1）

线上地址：<https://github-ranking.airende.vip>（公开，数据为发布时的实时快照）
备用 workers.dev 地址：<https://github-ai-ranking.speedreadingstudio.workers.dev>（国内网络被污染，仅作海外/代理备用）

- **架构**：Cloudflare Workers 托管静态前端（`index.html` + `assets/`）+ 静态数据快照（`data/ranking.json`、`data/status.json`）+ 边缘 API；收藏与备注存入 Cloudflare D1 表 `favorites`。
- **游客模式（默认）**：站点不开放注册与账号登录，访客的收藏与备注直接存在浏览器 `localStorage`（键 `aihn-favs-v2`），带备注、可编辑、可导出备份；收藏弹层、收藏夹顶部提醒条、toast 与空状态都会提示「只保存在本机浏览器，清除浏览器数据/换设备会丢失」。点顶栏「登录」会弹出「暂不支持注册，目前仅支持游客模式」的说明。
- **管理员登录**：说明弹层底部保留「管理员登录」入口，账号 `airende` 仍可正常登录（密码通过 Worker Secret `ADMIN_PASSWORD` 配置，会话是 HMAC 签名 HttpOnly Cookie，30 天有效）；登录后收藏/备注改为云端 D1 同步，退出后回到游客模式并恢复本机收藏。
- **只读快照**：云端隐藏「立即更新」按钮，`/api/refresh` 返回 403；更新数据时在本地跑 `.venv/bin/python -m backend.update`，再执行下面的重新部署。
- **自动更新（GitHub Actions）**：`.github/workflows/daily-update.yml` 每天 20:30 UTC（北京时间 04:30）自动执行「恢复榜单数据库 → `backend.update` 采集 → `prepare.mjs` 导出快照 → `wrangler deploy`」，也支持在 Actions 页面 `workflow_dispatch` 手动触发。数据库通过 `actions/cache` 在两次运行间复用（历史简介、Star 历史、周期快照都保留），首次运行用 `data/seed/aihn.db.gz` 初始化。需要仓库 Secrets：`AIHN_GITHUB_TOKEN`（GitHub API 令牌）、`LLM_API_KEY`（DeepSeek）、`CLOUDFLARE_API_TOKEN`（Workers 部署权限）、`CLOUDFLARE_ACCOUNT_ID`；Variables：`LLM_BASE_URL`、`LLM_MODEL`。
- **首屏加载**：云端无本地缓存时先展示骨架屏并拉取 `/api/ranking`（响应带 `Cache-Control: public, max-age=300, stale-while-revalidate=600`），加载完成再渲染真实榜单，不会先闪演示数据；已有缓存则秒开旧快照并后台刷新。
- **重新部署**：

```bash
cd cloudflare
npm install                      # 首次
node prepare.mjs                 # 生成 public/（注入 AIHN_CLOUD、导出 ranking.json / status.json）
CLOUDFLARE_ACCOUNT_ID=b97da3f096a22feecf03237863600ca4 npx wrangler deploy   # 域名所在账号（快速阅读系统）
```

> 账号说明：域名 `airende.vip` 在账号「快速阅读系统」（`b97da3...`），Worker 与 D1 也部署在该账号；`wrangler login` 后同时能看到 `airende098@gmail.com` 的旧账号（`8ede...`，旧部署已弃用）。部署/放密钥/D1 命令都要带 `CLOUDFLARE_ACCOUNT_ID=b97da3f096a22feecf03237863600ca4`，自定义域名路由写在 `cloudflare/wrangler.toml` 的 `routes` 里。

- **修改登录密码**：`cd cloudflare && CLOUDFLARE_ACCOUNT_ID=b97da3f096a22feecf03237863600ca4 npx wrangler secret put ADMIN_PASSWORD`（输入新密码）；`SESSION_SECRET` 同理，改后所有旧会话失效。
- **云端口径**：`cloudflare/worker.js`（API + 鉴权 + D1 收藏）、`cloudflare/schema.sql`（D1 建表）、`cloudflare/prepare.mjs`（站点构建）、`backend/export_cloud.py`（快照导出）。

## 数据口径（全部为真实数据）

| 榜单 | 涨星口径（`growth`） | 排名依据 |
| :--- | :--- | :--- |
| 日榜 | 截至昨日（UTC）最近 **1 个完整自然日** 的新增 Star | 本榜涨星降序 |
| 周榜 | 最近 **7 个完整自然日** 的新增 Star | 先剔除**当日日榜 Top 20**，再按涨星降序；不足 20 条时由被剔除的日榜项目按 7 天涨星顺延补位 |
| 月榜 | 最近 **30 个完整自然日** 的新增 Star | 先剔除**当日日榜 + 本周周榜**已上榜项目，再按涨星降序；不足 20 条时按 30 天涨星顺延补位 |
| 上升最快 | 最近 **7 个完整自然日** 的新增 Star（卡片另显示 7 天涨速） | 本榜**涨速**降序：涨速 = 近 7 天新增 ÷ max(7 天前总 Star, 100)；入选门槛 7 天前总 Star ≥ 500 且近 7 天新增 ≥ 100 |
| 新星榜 | 最近 **7 个完整自然日** 的新增 Star（卡片显示 7 天涨速） | 创建于近 **90 天**、总 Star < 5,000、近 7 天新增 ≥ 50，按同一**涨速**公式降序（分母下限 100） |
| 8 个分类榜 | 最近 **7 个完整自然日** 的新增 Star | 本榜涨星降序（且项目主分类 = 本分类） |

- **候选发现**：GitHub Trending（日 / 周 / 月 × 23 个语言页）关键词预筛 + GitHub Search API 按分类 Topics 检索 + 6 条「近 90 天创建」检索式（给新星榜补充新仓库）；候选池缓存 12 小时。
- **元数据**：GitHub REST API（Star、语言、Topics、最近推送时间、创建时间、描述）。
- **涨星**：`GET /repos/{owner}/{repo}/stargazers/history`（按周聚合、含每日新增），统计完整自然日，不含当天未结算数据。
- **跨榜去重**：日榜 / 周榜 / 月榜三榜互不重复（当前各 20 条、合计 60 个不同项目）。周榜剔除当日日榜已上榜项目，月榜再剔除周榜项目，榜内名次仍按各自涨星降序；`boards[]` 的 `weekly` / `monthly` 带 `note` 说明，页面榜单头部会展示。分类榜、上升最快、新星榜不受影响。
- **AI 判定 / 分类 / 中文简介 / 3 个辅助标签**：DeepSeek `deepseek-chat`（OpenAI 兼容接口）。**简介是 1 句话、30–60 字左右的简洁中文**（讲清「它是什么、能帮谁解决什么问题」，不堆术语、不写套话），标签 3 个；覆盖**全部判定为 AI 的项目**（全库搜索也能看到中文），结果按 `repo_id` 永久缓存——每日更新只为**新出现的项目**调用 AI 生成简介，已有项目直接复用历史简介（`collector._summarize_ranked` 只处理 `desc_zh` 为空的项目）；接口异常时自动回退英文原简介与规则分类。改风格后可用 `python -m backend.resummarize` 全量重写（自动备份到 `data/backups/`，校验范围 24–80 字）。
- **7 天柱状图（`spark`）**：同一份 Star 历史里取最近 7 个完整自然日的每日新增，存到 `projects.spark`；日榜的末柱 = 当日涨星，周榜/分类榜 7 柱之和 = 近 7 天涨星。
- **可玩性特征（`features`）**：对入榜项目逐个读 README（`GET /repos/{o}/{r}/readme`，raw），由 DeepSeek 判断 6 个布尔特征，按 `repo_id` 永久缓存（当前覆盖入榜 176 个，166 个至少命中 1 项：本地可跑 150 / 免 API Key 120 / 支持中文 69 / 完整应用 63 / 扩展·MCP 54 / 有 Demo 34）；未命中任何特征的卡片不展示徽章。
- **全库搜索**：`/api/ranking` 的 `projects` 包含全部 AI 项目（当前 **1010 个**，gzip 后约 140 KB）；`meta.libraryCount` 给出总数。全库搜索按 `g7`（近 7 天新增）排序，不显示升降；前端最多渲染前 100 条。
- **独立快照**：`snapshots(board_id, period_key, rank, repo_id, growth, delta)`。
  - 日榜 / 分类榜 `period_key = YYYY-MM-DD`，周榜 `YYYY-Www`（ISO 周），月榜 `YYYY-MM`；
  - 同周期内多次刷新只覆盖当期快照，**每榜的升降 `delta` 只对照本榜自己上一期快照**；
  - 首次运行（无历史快照）按规划文档统一标记为「新」，次日（周/月榜下一个周期）开始出现真实升降。

## 目录结构

```
index.html            前端单页（13 个一级榜单、全库搜索、变化播报、随机逛逛、弹层、收藏夹、深色模式）
assets/styles.css     样式（浅/深色令牌，红涨绿跌）
assets/app.js         交互脚本：优先 /api/ranking 实时数据（localStorage 缓存秒开），否则演示数据
assets/data.js        内置演示数据（file:// 或后端未就绪时的兜底）
assets/icon.svg       应用图标矢量源（圆角版，用作 favicon；含方形全幅 PNG 导出：icon-192/512、apple-touch-icon 180、favicon.ico / favicon-32）
assets/site.webmanifest  PWA / 桌面快捷方式清单（名称「AI GitHub 涨星榜 / 涨星榜」、standalone、图标）
backend/
  config.py           .env 配置加载
  catalog.py          13 个榜单定义（「上升最快」「新星榜」带 metric=rate）、语言配色、分类检索式、新库检索式、6 个可玩性特征目录
  github.py           Trending 解析 + GitHub REST 客户端（重试 / 限速 / README 读取）
  growth.py           由 Star 历史计算近 1 / 7 / 30 天新增与 7 日柱 spark
  llm.py              DeepSeek 调用（分类、摘要、可玩性特征，JSON 模式）
  collector.py        一次完整更新流程 + 快照写入
  db.py               SQLite（WAL）存储与查询
  main.py             FastAPI：静态托管（GZip）+ /api/ranking /api/status /api/refresh /api/health + 每日定时任务
  update.py           CLI：python -m backend.update
  rebuild.py          CLI：python -m backend.rebuild（离线重算日/周/月快照，不调 GitHub / LLM）
  resummarize.py      CLI：python -m backend.resummarize（全量重写详细易懂版中文简介）
  export_cloud.py     导出云端静态快照（ranking.json / status.json）
cloudflare/
  worker.js           Cloudflare Worker：云端静态资源 + 登录鉴权 + 收藏/备注 API（D1）
  wrangler.toml       Worker / Assets / D1 绑定配置
  schema.sql          D1 表结构（favorites）
  prepare.mjs         构建 cloudflare/public：注入云端标记 + 拷贝前端 + 导出数据快照
data/aihn.db          SQLite 数据（不入库）
tools/                自检脚本
功能规划.md           产品与技术规划（v1.7）
```

## API

| 接口 | 说明 |
| :--- | :--- |
| `GET /api/ranking` | 返回 `window.AIHN_DATA` 同构 JSON：`meta / boards / features / languages / projects / rankings / changes`。`boards` 带 `metric`，`rising`、`newstar` 榜条目带 `rate`；`projects` 含全部 AI 项目（`created`、`spark`、`feat`、`g7`）；`changes[boardId]` 是该榜相对上一期的 `{new, dropped, riser:{id,delta}, topNew, prevCount, total}` |
| `GET /api/status` | 服务状态：`updating`、`progress`、`lastUpdate`、`lastResult`、`lastError`、`counts`（含 `features` 覆盖数）等 |
| `POST /api/refresh` | 触发一次后台真实更新（已有任务在跑时返回 `started:false`） |
| `GET /api/health` | 健康检查 |

前端行为：打开页面先秒开本地缓存 → 拉 `/api/ranking` 覆盖为最新 → 若距上次更新超过冷却阈值（默认 6 小时）自动 `POST /api/refresh`，轮询 `/api/status` 完成后提示并刷新视图；顶部「立即更新」手动触发同一流程。

## 配置（.env）

| 配置项 | 说明 | 默认值 |
| :--- | :--- | :--- |
| `GITHUB_TOKEN` | GitHub 个人令牌（公开仓库只读即可），限额 60 → 5000 次/小时 | 空 |
| `LLM_API_KEY` | DeepSeek API Key；不填则降级英文简介 + 规则分类 | 空 |
| `LLM_BASE_URL` | OpenAI 兼容端点 | `https://api.deepseek.com` |
| `LLM_MODEL` | 模型 | `deepseek-chat` |
| `REFRESH_COOLDOWN_HOURS` | 刷新页面触发后台更新的冷却小时数 | `6` |
| `AUTO_UPDATE_AT` | 每日定时更新时刻（北京时间 HH:MM） | `04:30` |
| `TOP_N` | 每榜条数 | `20` |
| `PORT` | 服务端口 | `8000` |

## 自检

```bash
.venv/bin/python tools/backend-check.py          # 后端逻辑：周期键、独立快照升降、涨星计算、payload 组装（临时库）
node tools/live-check.mjs                         # 实时模式：[1-4] 接口 + 浏览器（约 20s）→ [5] 直接调接口真实更新一次（约 2–4 分钟）
node tools/live-check.mjs --skip-refresh          # 同上，跳过真实更新（约 20 秒）
node tools/refresh-ui-check.mjs                   # 实时模式：浏览器里点「立即更新」的交互链路（打桩后端响应，约 8 秒）
node tools/ui-features-check.mjs                  # 实时模式：全库搜索 / 随机逛逛 / URL 深链（约 10 秒）
.venv/bin/python -m backend.rebuild              # 改了榜单排序规则后：用库里缓存离线重算周/月榜快照（不耗 GitHub 配额）
.venv/bin/python -m backend.resummarize          # 重写全部 AI 项目的中文简介（约 3–5 分钟，自动备份旧文案）
CLOUD_BASE=https://github-ranking.airende.vip CLOUD_PW='管理员密码' node tools/cloud-check.mjs   # 云端站点：游客模式（登录提示/本机收藏/刷新恢复）+ 管理员登录（云端同步/清理测试项/退出回游客）
node tools/cdp-check.mjs                          # 演示模式兜底（静态 8899 或 file://，无需后端）
AIHN_BASE="http://127.0.0.1:8000/" node tools/contrast-check.mjs      # 对比度审计（实时）
node tools/contrast-check.mjs                     # 对比度审计（演示，8899）
python3 .../corporate-site-builder/scripts/verify_site.py .   # 站点结构校验
```

## 已知边界

- **收藏夹 / 备注**：游客模式存浏览器 `localStorage`（键 `aihn-favs-v2`），换设备或清除浏览器数据会丢失，可用收藏夹的「导出备份」留 JSON；仅管理员登录后走云端 D1。
- **演示兜底** `assets/data.js` 仍是旧版 11 榜示例（不含「上升最快」「新星榜」、无 spark / 可玩性 / 变化播报），只在没有后端时出现；连上后端后 13 个榜单与全部新功能生效（全库搜索仅实时模式提供）。
- **一次更新耗时**：候选池复用时约 2–4 分钟；首次或候选池过期（含 48 条分类检索 + 6 条新库检索）更久；全库摘要首次补齐约多 2–4 分钟。受 GitHub API 5000 次/小时配额约束，更新前会检查剩余配额。
- **分类与 AI 判定**由大模型完成并缓存，个别边界项目（如带 AI 能力的通用工具）归类可能与直觉不同。
- **可玩性特征**只为入榜项目（约 190 个）读取 README 并按 `repo_id` 永久缓存；全库搜索里未入榜项目没有徽章。
- **GitHub 配额保护**：一次更新约 1000–1200 次 API 调用（970+ 仓库 Star 历史 + 元数据 + 检索 + 约 190 次 README），每小时限额 5000；剩余配额不足时更新会直接中止并保留旧数据，页面提示「更新失败：GitHub API 剩余配额不足…」，等整点重置后再试即可。
- `.env` 含密钥，已被 `.gitignore` 忽略，**不要提交或外传**；如密钥泄露请立即在 GitHub / DeepSeek 后台吊销重发。
