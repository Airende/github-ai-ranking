"""离线重写全部 AI 项目的中文简介（简洁版）：只调用 DeepSeek，不访问 GitHub。

- 覆盖对象：projects 表中 is_ai=1 且分类有效的全部 AI 项目（没有原始简介/topics 的跳过，保留旧文案）；
- 先备份旧简介到 data/backups/summary_*.json；
- 新简介不合格（长度 24–80 字、必须中文、3 个中文标签）时保留旧文案，并在后续轮次用更小批次重试；
- 已写入 DB 的 desc_zh / tags 会被下次 /api/ranking 与云端导出直接使用。
- 日常更新只给「还没有中文简介的新项目」调用 AI，已有简介按 repo_id 永久复用（见 collector._summarize_ranked）。

用法：.venv/bin/python -m backend.resummarize [--limit N] [--workers 5] [--batch 5]
"""
from __future__ import annotations

import argparse
import json
import logging
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from pathlib import Path

from . import db
from .catalog import CATEGORY_IDS
from .config import settings
from .llm import LLMClient, summarize_repos

log = logging.getLogger("aihn.resummarize")


def _targets(limit: int | None) -> list[dict]:
    rows = [
        r for r in db.all_projects()
        if r.get("is_ai") == 1 and (r.get("category") or "") in CATEGORY_IDS
    ]
    rows.sort(key=lambda r: (-(r.get("stars") or 0), r["repo_id"]))
    return rows[:limit] if limit else rows


def _to_item(r: dict) -> dict:
    return {
        "full_name": r["full_name"],
        "description": r.get("description") or "",
        "topics": json.loads(r.get("topics") or "[]") or [],
        "language": r.get("language") or "",
    }


def _backup(rows: list[dict]) -> Path:
    out_dir = Path(settings.db_path).parent / "backups"
    out_dir.mkdir(parents=True, exist_ok=True)
    path = out_dir / f"summary_{datetime.now().strftime('%Y%m%d-%H%M%S')}.json"
    data = [
        {"repo_id": r["repo_id"], "full_name": r["full_name"],
         "desc_zh": r.get("desc_zh"), "tags": r.get("tags")}
        for r in rows
    ]
    path.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
    return path


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--limit", type=int, default=0, help="只处理前 N 个项目（调试用）")
    ap.add_argument("--workers", type=int, default=5)
    ap.add_argument("--batch", type=int, default=5)
    args = ap.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")

    rows = _targets(args.limit or None)
    backup = _backup(rows)
    log.info("目标 %d 个 AI 项目；旧简介已备份到 %s", len(rows), backup)

    llm = LLMClient(settings.llm_api_key, settings.llm_base_url, settings.llm_model)
    by_name = {r["full_name"]: r for r in rows}
    def _has_source(r: dict) -> bool:
        return bool((r.get("description") or "").strip()) or bool(json.loads(r.get("topics") or "[]") or [])

    pending = [r for r in rows if _has_source(r)]
    skipped = len(rows) - len(pending)
    total = len(pending)
    done = 0
    failed: list[str] = []
    t0 = time.time()

    plan = [(args.batch, args.workers), (3, max(2, args.workers - 1)), (1, max(2, args.workers - 1))]
    for round_no, (size, workers) in enumerate(plan, 1):
        if not pending:
            break
        log.info("第 %d 轮：待处理 %d 个，批次 %d，并发 %d", round_no, len(pending), size, workers)
        batches = [pending[i:i + size] for i in range(0, len(pending), size)]
        with ThreadPoolExecutor(max_workers=workers) as ex:
            for part in ex.map(lambda b: summarize_repos(llm, [_to_item(r) for r in b], batch_size=len(b)), batches):
                for name, got in part.items():
                    rec = by_name.get(name)
                    if not rec:
                        continue
                    db.set_summary(rec["repo_id"], got["desc"], got["tags"], "llm")
                    rec["desc_zh"] = got["desc"]
                    rec["tags"] = json.dumps(got["tags"], ensure_ascii=False)
                    done += 1
                pending = [r for r in pending if r["full_name"] not in part]
                if done and done % 50 < len(part):
                    el = int(time.time() - t0)
                    log.info("进度 %d / %d（%.0f%%），已用时 %ds", done, total, done / total * 100, el)
        failed = [r["full_name"] for r in pending]
        if pending:
            log.warning("第 %d 轮结束，仍有 %d 个不合格：%s", round_no, len(pending), ", ".join(failed[:12]))

    good = [r["desc_zh"] for r in rows if r.get("desc_zh")]
    lens = [len(x) for x in good]
    print(json.dumps({
        "target": len(rows), "rewritten": done, "skipped_no_source": skipped,
        "failed": failed, "backup": str(backup),
        "desc_len": {"min": min(lens) if lens else 0, "max": max(lens) if lens else 0,
                     "avg": round(sum(lens) / len(lens), 1) if lens else 0},
        "seconds": int(time.time() - t0),
    }, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
