"""离线重算核心榜单快照（日 / 周 / 月）：只读 SQLite 里已缓存的 d1 / d7 / d30 与 AI 分类，
不访问 GitHub / DeepSeek，用于调整榜单规则后快速刷新当天快照。

规则：
- 日榜：按近 1 天新增 d1 取 Top N；
- 周榜：按近 7 天新增 d7 排序，剔除当日日榜已上榜项目，不足按 d7 顺延补位；
- 月榜：按近 30 天新增 d30 排序，剔除日榜与周榜已上榜项目，不足按 d30 顺延补位。

用法：python -m backend.rebuild
"""
from __future__ import annotations

import logging

from . import collector, db
from .catalog import CATEGORY_IDS
from .config import settings

log = logging.getLogger("aihn.rebuild")


def rebuild_core_boards(top_n: int | None = None) -> dict[str, list[dict]]:
    recs = db.all_projects()
    ai = [
        r for r in recs
        if r.get("is_ai") == 1 and (r.get("category") or "") in CATEGORY_IDS and r.get("d1") is not None
    ]
    if not ai:
        raise RuntimeError("数据库里没有已计算涨幅的 AI 项目，无法离线重算")
    gains = {
        r["full_name"]: {"d1": r.get("d1") or 0, "d7": r.get("d7") or 0, "d30": r.get("d30") or 0}
        for r in ai
    }
    n = top_n or settings.top_n
    daily = collector.rank_top(ai, gains, "d1", n)
    daily_ids = {it["repo_id"] for it in daily}
    weekly = collector.rank_top(ai, gains, "d7", n, exclude_ids=daily_ids)
    weekly_ids = {it["repo_id"] for it in weekly}
    monthly = collector.rank_top(ai, gains, "d30", n, exclude_ids=daily_ids | weekly_ids)
    boards = {"weekly": weekly, "monthly": monthly}
    collector._write_snapshots(boards, db.now_cn())
    return {"daily": daily, "weekly": weekly, "monthly": monthly}


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    boards = rebuild_core_boards()
    for bid in ("daily", "weekly", "monthly"):
        log.info("%s: %d 条", bid, len(boards[bid]))
    log.info("快照已重算（daily 未改动，仅重算 weekly / monthly）")


if __name__ == "__main__":
    main()
