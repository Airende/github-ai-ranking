"""SQLite 存储：项目缓存、分类/摘要缓存、各榜独立周期快照、Star 历史与元信息。"""
from __future__ import annotations

import json
import sqlite3
import threading
from datetime import datetime, timedelta, timezone

from .config import settings

TZ_CN = timezone(timedelta(hours=8))
_LOCK = threading.RLock()

SCHEMA = """
PRAGMA journal_mode=WAL;
PRAGMA synchronous=NORMAL;

CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS projects (
  repo_id INTEGER PRIMARY KEY,
  full_name TEXT NOT NULL UNIQUE,
  owner TEXT NOT NULL DEFAULT '',
  name TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  stars INTEGER NOT NULL DEFAULT 0,
  language TEXT NOT NULL DEFAULT '',
  topics TEXT NOT NULL DEFAULT '[]',
  html_url TEXT NOT NULL DEFAULT '',
  pushed_at TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT '',
  fetched_at TEXT NOT NULL DEFAULT '',
  is_ai INTEGER,
  category TEXT,
  category_source TEXT,
  classified_at TEXT,
  desc_zh TEXT,
  tags TEXT,
  summary_source TEXT,
  summary_at TEXT,
  d1 INTEGER DEFAULT 0,
  d7 INTEGER DEFAULT 0,
  d30 INTEGER DEFAULT 0,
  rate REAL DEFAULT 0,
  spark TEXT DEFAULT '[]',
  features TEXT,
  features_at TEXT
);

CREATE TABLE IF NOT EXISTS snapshots (
  board_id TEXT NOT NULL,
  period_key TEXT NOT NULL,
  rank INTEGER NOT NULL,
  repo_id INTEGER NOT NULL,
  growth INTEGER NOT NULL,
  delta INTEGER,
  rate REAL,
  captured_at TEXT NOT NULL,
  PRIMARY KEY (board_id, period_key, rank)
);
CREATE INDEX IF NOT EXISTS idx_snapshots_board ON snapshots(board_id, period_key);

CREATE TABLE IF NOT EXISTS star_history (
  repo_id INTEGER NOT NULL,
  captured_on TEXT NOT NULL,
  stars INTEGER NOT NULL,
  PRIMARY KEY (repo_id, captured_on)
);

CREATE TABLE IF NOT EXISTS updates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  started_at TEXT NOT NULL,
  finished_at TEXT,
  status TEXT NOT NULL,
  message TEXT NOT NULL DEFAULT '',
  duration_ms INTEGER
);
"""


def get_conn() -> sqlite3.Connection:
    settings.db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(settings.db_path, timeout=30)
    conn.row_factory = sqlite3.Row
    return conn


MIGRATIONS = {
    "projects": {
        "d1": "INTEGER DEFAULT 0",
        "d7": "INTEGER DEFAULT 0",
        "d30": "INTEGER DEFAULT 0",
        "rate": "REAL DEFAULT 0",
        "spark": "TEXT DEFAULT '[]'",
        "features": "TEXT",
        "features_at": "TEXT",
    },
    "snapshots": {
        "rate": "REAL",
    },
}


def _migrate(conn: sqlite3.Connection) -> None:
    """为旧库补齐新增列（SQLite 的 ALTER TABLE ADD COLUMN）。"""
    for table, cols in MIGRATIONS.items():
        existing = {r["name"] for r in conn.execute(f"PRAGMA table_info({table})").fetchall()}
        for name, decl in cols.items():
            if name not in existing:
                conn.execute(f"ALTER TABLE {table} ADD COLUMN {name} {decl}")


def init_db() -> None:
    with _LOCK:
        conn = get_conn()
        try:
            conn.executescript(SCHEMA)
            _migrate(conn)
            conn.commit()
        finally:
            conn.close()


def now_cn() -> datetime:
    return datetime.now(TZ_CN)


def now_iso() -> str:
    return now_cn().isoformat(timespec="seconds")


def get_meta(key: str, default: str | None = None) -> str | None:
    conn = get_conn()
    try:
        row = conn.execute("SELECT value FROM meta WHERE key=?", (key,)).fetchone()
        return row["value"] if row else default
    finally:
        conn.close()


def set_meta(key: str, value: str) -> None:
    with _LOCK:
        conn = get_conn()
        try:
            conn.execute(
                "INSERT INTO meta(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
                (key, str(value)),
            )
            conn.commit()
        finally:
            conn.close()


# ---------------- 项目 ----------------

PROJECT_FIELDS = (
    "repo_id", "full_name", "owner", "name", "description", "stars", "language",
    "topics", "html_url", "pushed_at", "created_at", "fetched_at",
)


def upsert_project(p: dict) -> None:
    """写入/刷新仓库元数据；不会覆盖已有的 is_ai / category / desc_zh 缓存。"""
    with _LOCK:
        conn = get_conn()
        try:
            conn.execute(
                """
                INSERT INTO projects(repo_id, full_name, owner, name, description, stars, language,
                                     topics, html_url, pushed_at, created_at, fetched_at)
                VALUES(:repo_id, :full_name, :owner, :name, :description, :stars, :language,
                       :topics, :html_url, :pushed_at, :created_at, :fetched_at)
                ON CONFLICT(repo_id) DO UPDATE SET
                  full_name=excluded.full_name, owner=excluded.owner, name=excluded.name,
                  description=excluded.description, stars=excluded.stars, language=excluded.language,
                  topics=excluded.topics, html_url=excluded.html_url, pushed_at=excluded.pushed_at,
                  created_at=excluded.created_at, fetched_at=excluded.fetched_at
                """,
                {
                    "repo_id": p["repo_id"],
                    "full_name": p["full_name"],
                    "owner": p.get("owner") or p["full_name"].split("/")[0],
                    "name": p.get("name") or p["full_name"].split("/")[-1],
                    "description": (p.get("description") or "").strip(),
                    "stars": int(p.get("stars") or 0),
                    "language": p.get("language") or "",
                    "topics": json.dumps(p.get("topics") or [], ensure_ascii=False),
                    "html_url": p.get("html_url") or ("https://github.com/" + p["full_name"]),
                    "pushed_at": p.get("pushed_at") or "",
                    "created_at": p.get("created_at") or "",
                    "fetched_at": p.get("fetched_at") or now_iso(),
                },
            )
            conn.commit()
        finally:
            conn.close()


def get_unclassified_projects(limit: int = 5000) -> list[dict]:
    conn = get_conn()
    try:
        rows = conn.execute(
            "SELECT * FROM projects WHERE is_ai IS NULL ORDER BY stars DESC LIMIT ?", (limit,)
        ).fetchall()
        return [dict(r) for r in rows]
    finally:
        conn.close()


def set_classification(repo_id: int, is_ai: bool, category: str, source: str) -> None:
    with _LOCK:
        conn = get_conn()
        try:
            conn.execute(
                "UPDATE projects SET is_ai=?, category=?, category_source=?, classified_at=? WHERE repo_id=?",
                (1 if is_ai else 0, category or None, source, now_iso(), repo_id),
            )
            conn.commit()
        finally:
            conn.close()


def get_missing_summary(repo_ids: list[int]) -> list[dict]:
    """返回尚未生成合格中文摘要（或标签不足 3 个）的项目。"""
    if not repo_ids:
        return []
    conn = get_conn()
    try:
        marks = ",".join("?" for _ in repo_ids)
        rows = conn.execute(
            f"SELECT * FROM projects WHERE repo_id IN ({marks}) AND (desc_zh IS NULL OR desc_zh='' OR tags IS NULL)",
            list(repo_ids),
        ).fetchall()
        return [dict(r) for r in rows]
    finally:
        conn.close()


def set_summary(repo_id: int, desc_zh: str, tags: list[str], source: str = "llm") -> None:
    with _LOCK:
        conn = get_conn()
        try:
            conn.execute(
                "UPDATE projects SET desc_zh=?, tags=?, summary_source=?, summary_at=? WHERE repo_id=?",
                (desc_zh, json.dumps(tags, ensure_ascii=False), source, now_iso(), repo_id),
            )
            conn.commit()
        finally:
            conn.close()


def get_projects_by_ids(repo_ids: list[int]) -> dict[int, dict]:
    if not repo_ids:
        return {}
    conn = get_conn()
    try:
        marks = ",".join("?" for _ in repo_ids)
        rows = conn.execute(f"SELECT * FROM projects WHERE repo_id IN ({marks})", list(repo_ids)).fetchall()
        return {r["repo_id"]: dict(r) for r in rows}
    finally:
        conn.close()


def all_projects() -> list[dict]:
    conn = get_conn()
    try:
        rows = conn.execute("SELECT * FROM projects").fetchall()
        return [dict(r) for r in rows]
    finally:
        conn.close()


def get_project_by_name(full_name: str) -> dict | None:
    conn = get_conn()
    try:
        row = conn.execute("SELECT * FROM projects WHERE full_name=?", (full_name,)).fetchone()
        return dict(row) if row else None
    finally:
        conn.close()


def count_projects() -> dict:
    conn = get_conn()
    try:
        total = conn.execute("SELECT COUNT(*) c FROM projects").fetchone()["c"]
        ai = conn.execute("SELECT COUNT(*) c FROM projects WHERE is_ai=1").fetchone()["c"]
        summarized = conn.execute("SELECT COUNT(*) c FROM projects WHERE desc_zh IS NOT NULL AND desc_zh<>''").fetchone()["c"]
        featured = conn.execute("SELECT COUNT(*) c FROM projects WHERE features IS NOT NULL AND features<>''").fetchone()["c"]
        return {"total": total, "ai": ai, "summarized": summarized, "features": featured}
    finally:
        conn.close()


def set_gains(repo_id: int, d1: int, d7: int, d30: int, rate: float, spark: list[int]) -> None:
    """缓存该仓库最近一次计算的 1/7/30 天新增、7 天涨速与 7 日柱数据。"""
    with _LOCK:
        conn = get_conn()
        try:
            conn.execute(
                "UPDATE projects SET d1=?, d7=?, d30=?, rate=?, spark=? WHERE repo_id=?",
                (int(d1), int(d7), int(d30), float(rate), json.dumps([int(x) for x in spark]), repo_id),
            )
            conn.commit()
        finally:
            conn.close()


def get_missing_features(repo_ids: list[int]) -> list[dict]:
    if not repo_ids:
        return []
    conn = get_conn()
    try:
        marks = ",".join("?" for _ in repo_ids)
        rows = conn.execute(
            f"SELECT * FROM projects WHERE repo_id IN ({marks}) AND (features IS NULL OR features='')",
            list(repo_ids),
        ).fetchall()
        return [dict(r) for r in rows]
    finally:
        conn.close()


def set_features(repo_id: int, features: dict) -> None:
    with _LOCK:
        conn = get_conn()
        try:
            conn.execute(
                "UPDATE projects SET features=?, features_at=? WHERE repo_id=?",
                (json.dumps(features, ensure_ascii=False), now_iso(), repo_id),
            )
            conn.commit()
        finally:
            conn.close()


# ---------------- 快照 ----------------

def replace_snapshot(board_id: str, period_key: str, rows: list[dict], captured_at: str) -> None:
    """覆盖写入某榜某周期的快照（rows: [{rank, repo_id, growth}]）。"""
    with _LOCK:
        conn = get_conn()
        try:
            conn.execute("DELETE FROM snapshots WHERE board_id=? AND period_key=?", (board_id, period_key))
            conn.executemany(
                "INSERT INTO snapshots(board_id, period_key, rank, repo_id, growth, delta, rate, captured_at) VALUES(?,?,?,?,?,?,?,?)",
                [(board_id, period_key, r["rank"], r["repo_id"], r["growth"], r.get("delta"), r.get("rate"), captured_at) for r in rows],
            )
            conn.commit()
        finally:
            conn.close()


def previous_snapshot(board_id: str, period_key: str) -> dict[int, int]:
    """返回该榜在 period_key 之前最近一期的 {repo_id: rank}；没有则返回 {}。"""
    conn = get_conn()
    try:
        row = conn.execute(
            "SELECT period_key FROM snapshots WHERE board_id=? AND period_key<? ORDER BY period_key DESC LIMIT 1",
            (board_id, period_key),
        ).fetchone()
        if not row:
            return {}
        prev_key = row["period_key"]
        rows = conn.execute(
            "SELECT repo_id, rank FROM snapshots WHERE board_id=? AND period_key=?", (board_id, prev_key)
        ).fetchall()
        return {r["repo_id"]: r["rank"] for r in rows}
    finally:
        conn.close()


def current_snapshot(board_id: str, period_key: str) -> list[dict]:
    conn = get_conn()
    try:
        rows = conn.execute(
            "SELECT rank, repo_id, growth, delta, rate, captured_at FROM snapshots WHERE board_id=? AND period_key=? ORDER BY rank",
            (board_id, period_key),
        ).fetchall()
        return [dict(r) for r in rows]
    finally:
        conn.close()


def latest_snapshot(board_id: str) -> tuple[str | None, list[dict]]:
    conn = get_conn()
    try:
        row = conn.execute(
            "SELECT period_key FROM snapshots WHERE board_id=? ORDER BY period_key DESC LIMIT 1", (board_id,)
        ).fetchone()
        if not row:
            return None, []
        return row["period_key"], current_snapshot(board_id, row["period_key"])
    finally:
        conn.close()


def all_boards_latest_keys() -> dict[str, str]:
    conn = get_conn()
    try:
        rows = conn.execute("SELECT board_id, MAX(period_key) k FROM snapshots GROUP BY board_id").fetchall()
        return {r["board_id"]: r["k"] for r in rows}
    finally:
        conn.close()


# ---------------- 更新记录 ----------------

def log_update_start(started_at: str) -> int:
    with _LOCK:
        conn = get_conn()
        try:
            cur = conn.execute(
                "INSERT INTO updates(started_at, status, message) VALUES(?, 'running', '')", (started_at,)
            )
            conn.commit()
            return int(cur.lastrowid)
        finally:
            conn.close()


def log_update_finish(update_id: int, status: str, message: str, duration_ms: int) -> None:
    with _LOCK:
        conn = get_conn()
        try:
            conn.execute(
                "UPDATE updates SET finished_at=?, status=?, message=?, duration_ms=? WHERE id=?",
                (now_iso(), status, message[:500], duration_ms, update_id),
            )
            conn.commit()
        finally:
            conn.close()


def last_update_row() -> dict | None:
    conn = get_conn()
    try:
        row = conn.execute("SELECT * FROM updates ORDER BY id DESC LIMIT 1").fetchone()
        return dict(row) if row else None
    finally:
        conn.close()
