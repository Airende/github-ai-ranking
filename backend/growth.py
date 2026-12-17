"""由 GitHub 按周聚合的 Star 历史计算「最近 N 个完整日」的涨星数。

接口返回：最新周在前，每周 {week: 周起始日 UTC 零点时间戳, total, days: [周日..周六每日新增]}。
统计口径：只统计已经结束的完整自然日（UTC），不含当天（当天数据尚未结算完整），
因此「24 小时 / 7 天 / 30 天涨星」= 截至昨日（UTC）的最近 1 / 7 / 30 个完整日新增之和。
"""
from __future__ import annotations

from datetime import date, datetime, timedelta, timezone


def daily_counts(history: list[dict]) -> dict[date, int]:
    counts: dict[date, int] = {}
    for row in history or []:
        try:
            week_start = datetime.fromtimestamp(int(row["week"]), tz=timezone.utc).date()
        except Exception:  # noqa: BLE001
            continue
        for i, n in enumerate(row.get("days") or []):
            try:
                v = int(n or 0)
            except (TypeError, ValueError):
                v = 0
            if v:
                d = week_start + timedelta(days=i)
                counts[d] = counts.get(d, 0) + v
    return counts


def window_gain(counts: dict[date, int], days: int, anchor: date) -> int:
    """截至 anchor 前一日的最近 days 个完整日新增之和。"""
    return sum(counts.get(anchor - timedelta(days=k), 0) for k in range(1, days + 1))


def compute_gains(history: list[dict], anchor: date | None = None) -> dict[str, int]:
    anchor = anchor or datetime.now(timezone.utc).date()
    counts = daily_counts(history)
    return {
        "d1": window_gain(counts, 1, anchor),
        "d7": window_gain(counts, 7, anchor),
        "d30": window_gain(counts, 30, anchor),
    }


def compute_spark(history: list[dict], anchor: date | None = None, days: int = 7) -> list[int]:
    """最近 days 个完整自然日的每日新增 Star，按时间从旧到新排列（用于卡片迷你柱状图）。"""
    anchor = anchor or datetime.now(timezone.utc).date()
    counts = daily_counts(history)
    return [counts.get(anchor - timedelta(days=k), 0) for k in range(days, 0, -1)]
