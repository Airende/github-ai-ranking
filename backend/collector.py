"""一次完整的数据更新：发现候选 → 补全元数据 → 读 Star 历史算涨星 → AI 判定与分类 → 中文摘要 → 11 个榜单快照。"""
from __future__ import annotations

import json
import logging
import re
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

from . import db
from .catalog import (
    AI_KEYWORDS_PATTERN,
    BOARDS,
    CATEGORY_IDS,
    CATEGORY_SEARCHES,
    FRESH_SEARCHES,
    NEWSTAR_BASE_FLOOR,
    NEWSTAR_MAX_AGE_DAYS,
    NEWSTAR_MAX_STARS,
    NEWSTAR_MIN_GAIN,
    PLAY_FEATURE_KEYS,
    RULE_CATEGORY_KEYWORDS,
    SEARCH_PER_PAGE,
)
from .config import settings
from .github import GitHubClient
from .growth import compute_gains, compute_spark
from .llm import LLMClient, classify_repos, extract_features, summarize_repos

log = logging.getLogger("aihn.collector")

_UPDATE_LOCK = threading.Lock()
POOL_TTL_HOURS = 12  # 候选池（Search API 结果）缓存时长；Trending 与 Star 历史每次更新都会重抓
# 「上升最快」榜门槛：7 天前总 Star ≥ 500 且近 7 天新增 ≥ 100，避免刚创建的小仓库因基数太小刷出虚高涨幅
RISING_MIN_BASE = 500
RISING_MIN_GAIN = 100
RATE_BASE_FLOOR = NEWSTAR_BASE_FLOOR  # 涨速分母统一取 max(7天前总Star, 100)，新星榜和上升最快同一口径
PROGRESS = {"updating": False, "stage": "", "detail": "", "startedAt": None, "pct": 0}

AI_KW = re.compile(AI_KEYWORDS_PATTERN, re.I)


def is_updating() -> bool:
    return _UPDATE_LOCK.locked()


def _set_progress(stage: str, detail: str, pct: int) -> None:
    PROGRESS.update({"stage": stage, "detail": detail, "pct": pct})


def normalize_repo(d: dict) -> dict:
    full = d.get("full_name") or ""
    owner = (d.get("owner") or {}).get("login") if isinstance(d.get("owner"), dict) else full.split("/")[0]
    return {
        "repo_id": int(d["id"]),
        "full_name": full,
        "owner": owner or full.split("/")[0],
        "name": d.get("name") or full.split("/")[-1],
        "description": (d.get("description") or "").strip(),
        "stars": int(d.get("stargazers_count") or 0),
        "language": d.get("language") or "",
        "topics": d.get("topics") or [],
        "html_url": d.get("html_url") or ("https://github.com/" + full),
        "pushed_at": d.get("pushed_at") or "",
        "created_at": d.get("created_at") or "",
    }


def rule_classify(rec: dict) -> tuple[bool, str]:
    """未配置 LLM 或调用失败时的规则兜底：关键词归类。"""
    blob = " ".join([
        rec.get("full_name") or "", rec.get("description") or "",
        " ".join(json.loads(rec.get("topics") or "[]") or []),
    ]).lower()
    if not AI_KW.search(blob):
        return False, ""
    for cat, words in RULE_CATEGORY_KEYWORDS:
        if any(w in blob for w in words):
            return True, cat
    return True, "devtools"


def period_key_for(board_id: str, now_cn: datetime) -> str:
    if board_id == "weekly":
        iso = now_cn.isocalendar()
        return f"{iso[0]}-W{iso[1]:02d}"
    if board_id == "monthly":
        return now_cn.strftime("%Y-%m")
    return now_cn.strftime("%Y-%m-%d")


def rank_top(rows: list[dict], gains: dict[str, dict], metric: str, top_n: int,
             exclude_ids: set[int] | None = None) -> list[dict]:
    """按 metric 降序取前 top_n 个正增长项目。

    exclude_ids 中的项目先跳过（用于周榜剔除日榜、月榜剔除日榜+周榜）；若合格项目不足
    top_n，再按原指标顺序从被跳过的项目里顺延补位，仍保持满额榜单。
    """
    excl = exclude_ids or set()
    ordered = sorted(rows, key=lambda r: (-gains[r["full_name"]][metric], -r["stars"], r["repo_id"]))
    picked: list[dict] = []
    skipped: list[dict] = []
    for r in ordered:
        g = gains[r["full_name"]][metric]
        if g <= 0:
            continue
        item = {"repo_id": r["repo_id"], "growth": g}
        if r["repo_id"] in excl:
            skipped.append(item)
        elif len(picked) < top_n:
            picked.append(item)
    if len(picked) < top_n:
        picked.extend(skipped[: top_n - len(picked)])
    return picked


def _classify_pool(llm: LLMClient | None, pool: dict[str, dict]) -> None:
    """对未分类的候选仓库做 AI 判定 + 主分类（结果永久缓存到 projects 表）。"""
    ids = [p["repo_id"] for p in pool.values()]
    existing = db.get_projects_by_ids(ids)
    todo = [r for r in existing.values() if r["is_ai"] is None]
    if not todo:
        return
    items = [{
        "full_name": r["full_name"], "description": r["description"],
        "topics": json.loads(r["topics"] or "[]"), "language": r["language"], "stars": r["stars"],
    } for r in todo]

    results: dict[str, dict] = {}
    if llm is not None:
        batches = [items[i:i + 20] for i in range(0, len(items), 20)]
        with ThreadPoolExecutor(max_workers=4) as ex:
            for part in ex.map(lambda b: classify_repos(llm, b), batches):
                results.update(part)

    for r in todo:
        got = results.get(r["full_name"])
        if got is not None:
            if got.get("is_ai") and got.get("category") in CATEGORY_IDS:
                db.set_classification(r["repo_id"], True, got["category"], "llm")
            else:
                db.set_classification(r["repo_id"], False, "", "llm")
        else:
            # LLM 不可用 / 该批次失败 → 规则兜底
            is_ai, cat = rule_classify(r)
            db.set_classification(r["repo_id"], is_ai, cat if is_ai else "", "rule")

    # 兜底分类的仓库若模型恢复可用，后续更新可重新让模型确认
    if llm is not None:
        retry = [r for r in todo if results.get(r["full_name"]) is None]
        if retry:
            log.warning("LLM classification missing for %d repos (rule fallback used)", len(retry))


def _summarize_ranked(llm: LLMClient | None, repo_ids: list[int]) -> None:
    if llm is None:
        return
    # 只给「还没有中文简介的新项目」调用 AI；已有 desc_zh 的项目按 repo_id 永久复用历史简介
    missing = db.get_missing_summary(repo_ids)
    if not missing:
        log.info("summary: %d repos all reuse cached summaries, skip LLM", len(repo_ids))
        return
    items = [{
        "full_name": r["full_name"], "description": r["description"],
        "topics": json.loads(r["topics"] or "[]"), "language": r["language"],
    } for r in missing if (r["description"] or r["topics"])]
    if not items:
        return
    log.info("summary: %d new repos need LLM, %d repos reuse cached", len(items), max(len(repo_ids) - len(items), 0))
    by_name = {r["full_name"]: r["repo_id"] for r in missing}
    pending = items
    for attempt in range(3):
        if not pending:
            break
        size = 6 if attempt == 0 else 3
        batches = [pending[i:i + size] for i in range(0, len(pending), size)]
        with ThreadPoolExecutor(max_workers=4) as ex:
            for part in ex.map(lambda b: summarize_repos(llm, b), batches):
                for name, got in part.items():
                    repo_id = by_name.get(name)
                    if repo_id:
                        db.set_summary(repo_id, got["desc"], got["tags"], "llm")
                        pending = [it for it in pending if it["full_name"] != name]
        if pending:
            log.warning("summary attempt %d: %d repos still missing, retrying", attempt + 1, len(pending))


def _collect() -> str:
    gh = GitHubClient(settings.github_token)
    llm = LLMClient(settings.llm_api_key, settings.llm_base_url, settings.llm_model) if settings.llm_enabled else None
    try:
        # ---------- 1. Trending 发现（日 / 周 / 月 × 多语言） ----------
        _set_progress("trending", "抓取 GitHub Trending（日 / 周 / 月 × 多语言）", 4)
        trend_names: list[str] = []
        for since in ("daily", "weekly", "monthly"):
            try:
                items = gh.fetch_all_trending(since)
            except Exception as exc:  # noqa: BLE001
                log.warning("trending %s failed: %s", since, exc)
                items = {}
            for full, it in items.items():
                if AI_KW.search(full + " " + (it.get("description") or "")):
                    trend_names.append(full)
        trend_names = list(dict.fromkeys(trend_names))[:400]
        log.info("trending AI-like candidates: %d", len(trend_names))

        # ---------- 2. Search API 按分类扩充候选池（12 小时内复用已有候选池，节省 Search 配额与时间） ----------
        reuse_pool = False
        pool_ts = db.get_meta("pool_updated_at")
        if pool_ts:
            try:
                reuse_pool = (db.now_cn() - datetime.fromisoformat(pool_ts)).total_seconds() < POOL_TTL_HOURS * 3600
            except ValueError:
                reuse_pool = False
        raw_by_name: dict[str, dict] = {}
        if reuse_pool and db.count_projects()["total"] > 0:
            _set_progress("search", "复用近期候选池，跳过分类检索", 12)
            log.info("reusing candidate pool cached at %s", pool_ts)
        else:
            _set_progress("search", "按分类检索 AI 项目候选池", 12)
            for cat, queries in CATEGORY_SEARCHES.items():
                for q in queries:
                    try:
                        got = gh.search_repos(q, per_page=SEARCH_PER_PAGE)
                    except Exception as exc:  # noqa: BLE001
                        log.warning("search %r failed: %s", q, exc)
                        got = []
                    for it in got:
                        raw_by_name.setdefault(it["full_name"], it)
                log.info("search pool after %s: %d", cat, len(raw_by_name))
            # 新星榜候选：近 90 天创建的小仓库
            since_str = (db.now_cn().date() - timedelta(days=NEWSTAR_MAX_AGE_DAYS)).isoformat()
            for tpl in FRESH_SEARCHES:
                q = tpl.format(since=since_str)
                try:
                    got = gh.search_repos(q, per_page=SEARCH_PER_PAGE)
                except Exception as exc:  # noqa: BLE001
                    log.warning("fresh search %r failed: %s", q, exc)
                    got = []
                for it in got:
                    raw_by_name.setdefault(it["full_name"], it)
            log.info("search pool after fresh: %d", len(raw_by_name))
            db.set_meta("pool_updated_at", db.now_iso())

        # ---------- 3. 补全仓库元数据 ----------
        _set_progress("meta", "补全仓库元数据（Star / 语言 / Topics / 更新时间）", 28)
        # 复用候选池时，先装入库里已有的项目；Trending 新出现的仓库照常补全
        if reuse_pool:
            for rec in db.all_projects():
                raw_by_name.setdefault(rec["full_name"], {
                    "id": rec["repo_id"], "full_name": rec["full_name"], "owner": {"login": rec["owner"]},
                    "name": rec["name"], "description": rec["description"], "stargazers_count": rec["stars"],
                    "language": rec["language"], "topics": json.loads(rec["topics"] or "[]"),
                    "html_url": rec["html_url"], "pushed_at": rec["pushed_at"], "created_at": rec["created_at"],
                })
        need_meta = [f for f in trend_names if f not in raw_by_name]

        def _meta(full: str):
            try:
                return gh.get_repo(full)
            except Exception as exc:  # noqa: BLE001
                log.warning("repo meta %s failed: %s", full, exc)
                return None

        with ThreadPoolExecutor(max_workers=8) as ex:
            for d in ex.map(_meta, need_meta):
                if d:
                    raw_by_name.setdefault(d["full_name"], d)

        pool: dict[str, dict] = {}
        for full, d in raw_by_name.items():
            if not isinstance(d, dict) or not d.get("full_name"):
                continue
            if d.get("archived") or d.get("disabled") or d.get("fork") or d.get("private"):
                continue
            if not (d.get("description") or "").strip() and not d.get("topics"):
                continue
            p = normalize_repo(d)
            pool[p["full_name"]] = p
        log.info("candidate pool: %d", len(pool))

        # 配额检查：避免中途耗尽导致半成品
        try:
            core = gh.rate_limit()["core"]
            if core["remaining"] < len(pool) + 220:  # 候选池 + README + 检索与元数据的余量
                raise RuntimeError(f"GitHub API 剩余配额不足（{core['remaining']}），请稍后再试")
        except RuntimeError:
            raise
        except Exception as exc:  # noqa: BLE001
            log.warning("rate_limit check skipped: %s", exc)

        for p in pool.values():
            db.upsert_project(p)

        # ---------- 4. 读取 Star 历史，计算近 1 / 7 / 30 天新增、涨速与 7 日柱 ----------
        _set_progress("history", "读取 Star 历史并计算近 1 / 7 / 30 天新增", 42)
        anchor = datetime.now(timezone.utc).date()
        gains: dict[str, dict] = {}
        sparks: dict[str, list[int]] = {}

        def _hist(full: str):
            try:
                return full, gh.get_star_history(full, weeks=6)
            except Exception as exc:  # noqa: BLE001
                log.warning("star history %s failed: %s", full, exc)
                return full, None

        with ThreadPoolExecutor(max_workers=8) as ex:
            for full, hist in ex.map(_hist, list(pool.keys())):
                if hist is not None:
                    gains[full] = compute_gains(hist, anchor)
                    sparks[full] = compute_spark(hist, anchor)
        for full, g in gains.items():
            p = pool.get(full)
            if not p:
                continue
            base = max(p["stars"] - g["d7"], RATE_BASE_FLOOR)
            db.set_gains(p["repo_id"], g["d1"], g["d7"], g["d30"], round(g["d7"] / base, 4), sparks.get(full, []))
        log.info("star history ok: %d / %d", len(gains), len(pool))

        # ---------- 5. AI 判定与主分类（有缓存则跳过） ----------
        _set_progress("classify", "大模型判定是否属于 AI 项目并归类", 62)
        _classify_pool(llm, pool)

        recs = db.get_projects_by_ids([p["repo_id"] for p in pool.values()])
        ai = [r for r in recs.values()
              if r["is_ai"] == 1 and r["category"] in CATEGORY_IDS and r["full_name"] in gains]
        log.info("AI projects in pool: %d", len(ai))

        top_n = settings.top_n

        def ranked(rows: list[dict], metric: str, exclude_ids: set[int] | None = None) -> list[dict]:
            return rank_top(rows, gains, metric, top_n, exclude_ids)

        def rising(rows: list[dict]) -> list[dict]:
            """近 7 天涨速 = 近 7 天新增 ÷ 7 天前总 Star；基数 < 500 的不参与。"""
            cand = []
            for r in rows:
                g = gains[r["full_name"]]["d7"]
                base = r["stars"] - g
                if g < RISING_MIN_GAIN or base < RISING_MIN_BASE:
                    continue
                rate = g / max(base, RATE_BASE_FLOOR)
                cand.append((rate, g, r))
            cand.sort(key=lambda x: (-x[0], -x[1], x[2]["repo_id"]))
            return [{"repo_id": r["repo_id"], "growth": g, "rate": round(rate, 4)} for rate, g, r in cand[: settings.top_n]]

        def newstar(rows: list[dict]) -> list[dict]:
            """新星榜：近 90 天创建、总 Star < 5000、近 7 天新增 ≥ 50，按 7 天涨速排序。"""
            cutoff = (db.now_cn() - timedelta(days=NEWSTAR_MAX_AGE_DAYS)).strftime("%Y-%m-%d")
            fresh = 0
            cand = []
            for r in rows:
                created = (r.get("created_at") or "")[:10]
                if not created or created < cutoff:
                    continue
                fresh += 1
                g = gains[r["full_name"]]["d7"]
                if g < NEWSTAR_MIN_GAIN or r["stars"] >= NEWSTAR_MAX_STARS:
                    continue
                rate = g / max(r["stars"] - g, RATE_BASE_FLOOR)
                cand.append((rate, g, r))
            cand.sort(key=lambda x: (-x[0], -x[1], x[2]["repo_id"]))
            log.info("newstar candidates: fresh=%d qualified=%d", fresh, len(cand))
            return [{"repo_id": r["repo_id"], "growth": g, "rate": round(rate, 4)} for rate, g, r in cand[: settings.top_n]]

        # 跨榜互斥：日榜不变；周榜剔除当日日榜已上榜项目；月榜剔除日榜与周榜已上榜项目；
        # 剔除后不足 top_n 时由 rank_top 按原指标顺延补位（保持 20 条满额）。
        daily = ranked(ai, "d1")
        daily_ids = {it["repo_id"] for it in daily}
        weekly = ranked(ai, "d7", exclude_ids=daily_ids)
        weekly_ids = {it["repo_id"] for it in weekly}
        monthly = ranked(ai, "d30", exclude_ids=daily_ids | weekly_ids)
        boards: dict[str, list[dict]] = {
            "daily": daily,
            "weekly": weekly,
            "monthly": monthly,
            "rising": rising(ai),
            "newstar": newstar(ai),
        }
        for cid in CATEGORY_IDS:
            boards[cid] = ranked([r for r in ai if r["category"] == cid], "d7")

        # ---------- 6. 为全部 AI 项目生成中文摘要与辅助标签（按 repo_id 永久缓存，全库搜索也能显示中文） ----------
        _set_progress("summary", "DeepSeek 生成中文摘要与辅助标签", 68)
        ai_ids = sorted(r["repo_id"] for r in ai)
        _summarize_ranked(llm, ai_ids)

        # ---------- 7. 读 README 提取可玩性特征（只为入榜项目做，按 repo_id 永久缓存） ----------
        _set_progress("features", "读 README 并提取可玩性特征（Demo / 本地可跑 / 免 Key 等）", 82)
        ranked_ids = sorted({it["repo_id"] for rows in boards.values() for it in rows})
        _extract_features(gh, llm, ranked_ids)

        # ---------- 8. 写入各榜单各自独立的周期快照 ----------
        _set_progress("snapshot", "保存各榜单的独立周期快照", 94)
        _write_snapshots(boards, db.now_cn())

        summary = (
            f"候选 {len(pool)} 个，AI 项目 {len(ai)} 个，"
            f"日榜 {len(boards['daily'])} / 周榜 {len(boards['weekly'])} / 月榜 {len(boards['monthly'])} / "
            f"上升最快 {len(boards['rising'])} / 新星榜 {len(boards['newstar'])}，"
            f"分类榜共 {sum(len(boards[c]) for c in CATEGORY_IDS)} 条"
        )
        log.info("update done: %s", summary)
        return summary
    finally:
        gh.close()


def _extract_features(gh: GitHubClient, llm: LLMClient | None, repo_ids: list[int]) -> None:
    """为入榜项目读 README 并用 DeepSeek 提取可玩性特征；没有 README 或失败时不阻塞更新。"""
    if llm is None:
        return
    missing = db.get_missing_features(repo_ids)
    if not missing:
        return
    # 限制单次最多处理的数量，避免首次运行拖太久（其余下次更新继续补齐）
    missing = missing[: settings.top_n * 12]

    def _readme(rec: dict):
        try:
            return rec["full_name"], gh.get_readme(rec["full_name"])
        except Exception as exc:  # noqa: BLE001
            log.warning("readme %s failed: %s", rec["full_name"], exc)
            return rec["full_name"], None

    with ThreadPoolExecutor(max_workers=8) as ex:
        readmes = dict(ex.map(_readme, missing))

    by_name = {r["full_name"]: r["repo_id"] for r in missing}
    items = []
    for r in missing:
        text = readmes.get(r["full_name"])
        if text is None:
            continue  # 抓取失败：留给下次重试；404 视为空 README 也照常判断
        items.append({
            "full_name": r["full_name"], "description": r["description"],
            "topics": json.loads(r["topics"] or "[]"), "readme": text,
        })

    pending = items
    for attempt in range(2):
        if not pending:
            break
        batches = [pending[i:i + 5] for i in range(0, len(pending), 5)]
        with ThreadPoolExecutor(max_workers=4) as ex:
            for part in ex.map(lambda b: extract_features(llm, b), batches):
                for name, feat in part.items():
                    repo_id = by_name.get(name)
                    if repo_id:
                        db.set_features(repo_id, {k: bool(feat.get(k)) for k in PLAY_FEATURE_KEYS})
                        pending = [it for it in pending if it["full_name"] != name]
        if pending:
            log.warning("features attempt %d: %d repos still missing, retrying", attempt + 1, len(pending))
    log.info("features done: %d / %d", len(items) - len(pending), len(missing))


def _write_snapshots(boards: dict[str, list[dict]], now: datetime) -> None:
    """把各榜最新排名写成快照；升降与「新」只对照本榜自己的上一期快照计算。"""
    captured_at = now.isoformat(timespec="seconds")
    for b in BOARDS:
        bid = b["id"]
        if bid not in boards:
            continue  # 只重算部分榜单时，未传入的榜单快照保持不变
        key = period_key_for(bid, now)
        prev = db.previous_snapshot(bid, key)
        rows = []
        for i, it in enumerate(boards.get(bid) or []):
            rank = i + 1
            prev_rank = prev.get(it["repo_id"])
            delta = None if prev_rank is None else prev_rank - rank
            rows.append({"rank": rank, "repo_id": it["repo_id"], "growth": it["growth"],
                         "delta": delta, "rate": it.get("rate")})
        db.replace_snapshot(bid, key, rows, captured_at)


def run_update() -> bool:
    """同步执行一次更新；已有更新在跑时直接返回 False。"""
    if not _UPDATE_LOCK.acquire(blocking=False):
        return False
    started_iso = db.now_iso()
    upd_id = db.log_update_start(started_iso)
    PROGRESS.update({"updating": True, "stage": "start", "detail": "开始更新", "startedAt": started_iso, "pct": 0})
    t0 = time.time()
    try:
        summary = _collect()
        db.set_meta("last_update", db.now_iso())
        db.set_meta("last_result", "ok")
        db.set_meta("last_error", "")
        db.set_meta("last_summary", summary)
        db.log_update_finish(upd_id, "ok", summary, int((time.time() - t0) * 1000))
    except Exception as exc:  # noqa: BLE001
        log.exception("update failed")
        db.set_meta("last_result", "failed")
        db.set_meta("last_error", str(exc)[:300])
        db.log_update_finish(upd_id, "failed", str(exc), int((time.time() - t0) * 1000))
    finally:
        PROGRESS.update({"updating": False, "stage": "done", "detail": "", "pct": 100})
        _UPDATE_LOCK.release()
    return True
