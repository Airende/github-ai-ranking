"""FastAPI 应用：托管静态前端 + 提供 /api/ranking、/api/status、/api/refresh。"""
from __future__ import annotations

import json
import logging
import threading
import time
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from . import collector, db
from .catalog import BOARD_IDS, BOARD_BY_ID, BOARDS, CATEGORY_IDS, LANGUAGE_COLORS, PLAY_FEATURE_KEYS, PLAY_FEATURES
from .config import BASE_DIR, settings

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
logging.getLogger("httpx").setLevel(logging.WARNING)
log = logging.getLogger("aihn.main")

ASSETS_DIR = BASE_DIR / "assets"
INDEX_FILE = BASE_DIR / "index.html"
SCHEDULER_TICK_SECONDS = 20


# ---------------- 读取侧：组装前端所需数据结构 ----------------

def _tags_for(rec: dict) -> list[str]:
    if rec.get("tags"):
        try:
            tags = json.loads(rec["tags"])
            if isinstance(tags, list) and len(tags) >= 3:
                return [str(t) for t in tags[:3]]
        except Exception:  # noqa: BLE001
            pass
    # 降级：没有 LLM 标签时用 topics / 语言 / 分类名拼 3 个
    topics = []
    try:
        topics = [str(t) for t in (json.loads(rec.get("topics") or "[]") or []) if t]
    except Exception:  # noqa: BLE001
        pass
    cat_name = BOARD_BY_ID.get(rec.get("category") or "", {}).get("name", "AI")
    rest = topics + [rec.get("language") or "开源", cat_name]
    out = []
    for t in rest:
        if t and t not in out:
            out.append(t)
        if len(out) == 3:
            break
    return out


def _feat_list(rec: dict) -> list[str]:
    """"可玩性"特征：只输出为 true 的特征 key，减小 payload。"""
    if not rec.get("features"):
        return []
    try:
        data = json.loads(rec["features"])
    except Exception:  # noqa: BLE001
        return []
    return [k for k in PLAY_FEATURE_KEYS if isinstance(data, dict) and data.get(k)]


def _spark_list(rec: dict) -> list[int]:
    try:
        raw = json.loads(rec.get("spark") or "[]")
        return [int(x) for x in raw][-7:] if isinstance(raw, list) else []
    except Exception:  # noqa: BLE001
        return []


def _project_out(rec: dict) -> dict:
    desc_en = (rec.get("description") or "").strip()
    desc_zh = (rec.get("desc_zh") or "").strip()
    out = {
        "category": rec.get("category") or "",
        "lang": rec.get("language") or "Unknown",
        "stars": rec.get("stars") or 0,
        "updated": rec.get("pushed_at") or rec.get("fetched_at") or "",
        "created": (rec.get("created_at") or "")[:10],
        "tags": _tags_for(rec),
        "descEn": desc_en,
        "desc": desc_zh or desc_en or "暂无简介",
    }
    spark = _spark_list(rec)
    if spark and any(spark):
        out["spark"] = spark
    feat = _feat_list(rec)
    if feat:
        out["feat"] = feat
    if rec.get("d7"):
        out["g7"] = rec["d7"]
    return out


def build_payload() -> dict | None:
    last_update = db.get_meta("last_update")
    if not last_update or not db.get_meta("last_result") == "ok":
        # 没有成功更新过：返回 None，前端继续展示内置演示数据
        if not db.all_boards_latest_keys():
            return None
    projects: dict[str, dict] = {}
    rankings: dict[str, list] = {}
    changes: dict[str, dict] = {}
    languages: dict[str, str] = {}

    # 先放入全库 AI 项目（全库搜索用）：所有被判定为 AI 的仓库
    for rec in db.all_projects():
        if rec.get("is_ai") != 1:
            continue
        if (rec.get("category") or "") not in CATEGORY_IDS:
            continue
        projects[rec["full_name"]] = _project_out(rec)
        lang = rec.get("language") or "Unknown"
        if lang not in languages:
            languages[lang] = LANGUAGE_COLORS.get(lang, "#8B949E")

    for b in BOARDS:
        bid = b["id"]
        is_rate = b.get("metric") == "rate"  # 「上升最快」「新星榜」按涨速排名，growth 仍为新增 Star
        key, rows = db.latest_snapshot(bid)
        if not rows:
            rankings[bid] = []
            continue
        recs = db.get_projects_by_ids([r["repo_id"] for r in rows])
        out = []
        id_by_repo: dict[int, str] = {}
        for r in rows:
            rec = recs.get(r["repo_id"])
            if not rec:
                continue
            full = rec["full_name"]
            stars = rec.get("stars") or 0
            if full not in projects:
                projects[full] = _project_out(rec)
                lang = rec.get("language") or "Unknown"
                if lang not in languages:
                    languages[lang] = LANGUAGE_COLORS.get(lang, "#8B949E")
            id_by_repo[r["repo_id"]] = full
            item = {"id": full, "growth": r["growth"], "delta": r["delta"]}
            if is_rate:
                # 涨速 = 近 7 天新增 ÷ max(7 天前总 Star, 100)（与采集口径一致）
                rate = r.get("rate")
                if rate is None:
                    rate = round(r["growth"] / max(1, stars - r["growth"]), 4)
                item["rate"] = round(float(rate), 4)
            out.append(item)
        rankings[bid] = out

        # 榜单变化播报：相对本榜上一期的新上榜 / 掉榜 / 升幅最大
        prev = db.previous_snapshot(bid, key) if key else {}
        if out:
            cur_ids = set(id_by_repo)
            riser = None
            top_new = None
            for it in out:
                d = it.get("delta")
                if d is not None and d > 0 and (riser is None or d > riser["delta"]):
                    riser = {"id": it["id"], "delta": d}
            for it in out:
                if it.get("delta") is None:
                    if top_new is None:
                        top_new = it["id"]
            changes[bid] = {
                "new": sum(1 for it in out if it.get("delta") is None),
                "dropped": sum(1 for rid in prev if rid not in cur_ids),
                "riser": riser,
                "topNew": top_new,
                "prevCount": len(prev),
                "total": len(out),
            }

    return {
        "meta": {
            "demo": False,
            "lastUpdate": last_update,
            "cooldownHours": settings.cooldown_hours,
            "topN": settings.top_n,
            "autoUpdateAt": settings.auto_update_at,
            "libraryCount": len(projects),
            "source": "github-trending+api+star-history / deepseek",
        },
        "boards": [
            {
                **{k: b[k] for k in ("id", "type", "name", "tab", "eyebrow", "prev", "desc") if k in b},
                **({"note": b["note"]} if b.get("note") else {}),
                "metric": b.get("metric", "growth"),
            }
            for b in BOARDS
        ],
        "features": {
            "keys": PLAY_FEATURE_KEYS,
            "names": {f["key"]: f["name"] for f in PLAY_FEATURES},
            "descs": {f["key"]: f["desc"] for f in PLAY_FEATURES},
        },
        "languages": languages,
        "projects": projects,
        "rankings": rankings,
        "changes": changes,
    }


# ---------------- 调度 ----------------

def _run_update_in_thread() -> threading.Thread:
    t = threading.Thread(target=collector.run_update, name="aihn-update", daemon=True)
    t.start()
    return t


def _scheduler_loop() -> None:
    """低频定时更新：每天到 AUTO_UPDATE_AT 触发一次。"""
    while True:
        try:
            now = db.now_cn()
            today = now.strftime("%Y-%m-%d")
            if now.strftime("%H:%M") == settings.auto_update_at and db.get_meta("last_auto_date") != today:
                db.set_meta("last_auto_date", today)
                if not collector.is_updating():
                    log.info("scheduled auto update triggered at %s", now.isoformat(timespec="seconds"))
                    _run_update_in_thread()
        except Exception:  # noqa: BLE001
            log.exception("scheduler tick failed")
        time.sleep(SCHEDULER_TICK_SECONDS)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    db.init_db()
    threading.Thread(target=_scheduler_loop, name="aihn-scheduler", daemon=True).start()
    if not db.get_meta("last_update") and not db.all_boards_latest_keys():
        log.info("empty database detected, starting initial data collection in background")
        _run_update_in_thread()
    yield


app = FastAPI(title="AI GitHub 涨星榜", version="2.1.0", lifespan=lifespan)
app.add_middleware(GZipMiddleware, minimum_size=800)
app.mount("/assets", StaticFiles(directory=str(ASSETS_DIR)), name="assets")


@app.get("/", include_in_schema=False)
@app.get("/index.html", include_in_schema=False)
def index() -> FileResponse:
    return FileResponse(INDEX_FILE, media_type="text/html; charset=utf-8",
                        headers={"Cache-Control": "no-cache"})


@app.get("/api/ranking")
def api_ranking():
    payload = build_payload()
    if payload is None:
        return JSONResponse({"detail": "数据尚未就绪"}, status_code=503)
    return JSONResponse(payload, headers={"Cache-Control": "no-store"})


@app.get("/api/status")
def api_status():
    last_row = db.last_update_row() or {}
    return {
        "updating": collector.is_updating(),
        "progress": collector.PROGRESS,
        "lastUpdate": db.get_meta("last_update"),
        "lastResult": db.get_meta("last_result"),
        "lastError": db.get_meta("last_error") or "",
        "lastSummary": db.get_meta("last_summary") or "",
        "lastFinishedAt": last_row.get("finished_at"),
        "cooldownHours": settings.cooldown_hours,
        "autoUpdateAt": settings.auto_update_at,
        "counts": db.count_projects(),
        "boards": BOARD_IDS,
        "llmEnabled": settings.llm_enabled,
        "githubTokenEnabled": settings.github_enabled,
    }


@app.post("/api/refresh")
def api_refresh():
    if collector.is_updating():
        return {"started": False, "updating": True}
    _run_update_in_thread()
    return {"started": True, "updating": True}


@app.get("/api/health")
def api_health():
    return {"ok": True, "lastUpdate": db.get_meta("last_update"), "updating": collector.is_updating()}


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("backend.main:app", host="127.0.0.1", port=settings.port, reload=False)
