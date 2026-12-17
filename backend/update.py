"""命令行执行一次完整更新：python -m backend.update"""
from __future__ import annotations

import logging
import time

from . import collector, db
from .config import settings

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
logging.getLogger("httpx").setLevel(logging.WARNING)


def main() -> None:
    db.init_db()
    t0 = time.time()
    print(f"[update] 开始，数据库：{settings.db_path}")
    started = collector.run_update()
    if not started:
        print("[update] 已有更新任务在运行")
        return
    row = db.last_update_row() or {}
    print(f"[update] {row.get('status')} · {time.time() - t0:.1f}s · {row.get('message')}")
    if row.get("status") != "ok":
        raise SystemExit(1)
    counts = db.count_projects()
    print(f"[update] projects={counts['total']} ai={counts['ai']} summarized={counts['summarized']}")


if __name__ == "__main__":
    main()
