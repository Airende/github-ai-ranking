"""后端逻辑自检（使用临时 SQLite，不影响 data/aihn.db）：
python tools/backend-check.py
验证：周期键、各榜独立快照的升降/新上榜计算、Star 历史涨星计算、payload 组装。
"""
from __future__ import annotations

import os
import sys
import tempfile
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
_tmp = tempfile.mkdtemp(prefix="aihn-test-")
os.environ["AIHN_DB_PATH"] = str(Path(_tmp) / "test.db")

from backend import collector, db  # noqa: E402
from backend.catalog import BOARD_IDS, BOARDS  # noqa: E402
from backend.growth import compute_gains, compute_spark, daily_counts, window_gain  # noqa: E402
from backend.main import build_payload  # noqa: E402

failures = 0


def ok(cond, msg, extra=""):
    global failures
    print(("  PASS  " if cond else "  FAIL  ") + msg + (("  -> " + str(extra)) if extra else ""))
    if not cond:
        failures += 1


db.init_db()
TZ = timezone(timedelta(hours=8))

print("[1] 周期键")
now = datetime(2026, 12, 17, 11, 30, tzinfo=TZ)
ok(collector.period_key_for("daily", now) == "2026-12-17", "日榜周期键 = 当天")
ok(collector.period_key_for("agent", now) == "2026-12-17", "分类榜周期键 = 当天")
ok(collector.period_key_for("weekly", now) == "2026-W51", "周榜周期键 = ISO 周", collector.period_key_for("weekly", now))
ok(collector.period_key_for("monthly", now) == "2026-12", "月榜周期键 = 年月")
ok(collector.period_key_for("weekly", datetime(2026, 12, 28, 0, 5, tzinfo=TZ)) == "2026-W53", "跨年 ISO 周键")

print("[2] 上一期基线（2026-11-28，W48 / 2026-11）：各榜均为 1001..1020")
day_prev = datetime(2026, 11, 28, 11, 0, tzinfo=TZ)
day1 = datetime(2026, 12, 16, 11, 0, tzinfo=TZ)
day2 = datetime(2026, 12, 17, 11, 0, tzinfo=TZ)
base_ids = list(range(1001, 1021))
for b in BOARDS:
    db.replace_snapshot(b["id"], collector.period_key_for(b["id"], day_prev), [
        {"rank": j + 1, "repo_id": rid, "growth": 100, "delta": None} for j, rid in enumerate(base_ids)
    ], day_prev.isoformat(timespec="seconds"))


def mk(offset: int, new_id: int | None = None):
    """生成某榜 20 条排名：id 顺序循环右移 offset 位；可选在首位插入新上榜项目并挤掉末位。"""
    ids = base_ids[offset:] + base_ids[:offset]
    if new_id is not None:
        ids = [new_id] + ids[:19]
    return [{"repo_id": rid, "growth": 5000 - i * 100} for i, rid in enumerate(ids)]


def expected_deltas(board_rows: list[dict], prev: dict[int, int]) -> list[int | None]:
    out = []
    for i, it in enumerate(board_rows):
        pr = prev.get(it["repo_id"])
        out.append(None if pr is None else pr - (i + 1))
    return out


print("[3] 2026-12-16 快照：与 11-28 的上一期分别比对（周/月榜跨期，日/分类榜换日）")
boards_d1 = {}
for i, b in enumerate(BOARDS):
    bid = b["id"]
    boards_d1[bid] = mk(i % 5, new_id=(2000 + i) if bid in ("daily", "agent") else None)
collector._write_snapshots(boards_d1, day1)
for i, b in enumerate(BOARDS):
    bid = b["id"]
    key = collector.period_key_for(bid, day1)
    rows = db.current_snapshot(bid, key)
    prev = db.previous_snapshot(bid, key)
    exp = expected_deltas(boards_d1[bid], prev)
    ok([r["delta"] for r in rows] == exp, f"{bid} 12-16 快照 delta 与上一期一致（前 5 项）", [r["delta"] for r in rows[:5]])
    if bid in ("daily", "agent"):
        ok(rows[0]["delta"] is None and rows[1]["delta"] == prev[boards_d1[bid][1]["repo_id"]] - 2,
           f"{bid} 首位为新上榜（None），第 2 名 delta 按上一期名次正确计算", [rows[0]["delta"], rows[1]["delta"]])

print("[4] 2026-12-17 快照：日/分类榜对照 12-16，周/月榜仍对照跨期基线")
boards_d2 = {b["id"]: mk((i + 2) % 5, new_id=2100 + i) for i, b in enumerate(BOARDS)}
prevs = {b["id"]: db.previous_snapshot(b["id"], collector.period_key_for(b["id"], day2)) for b in BOARDS}
collector._write_snapshots(boards_d2, day2)
for b in BOARDS:
    bid = b["id"]
    rows = db.current_snapshot(bid, collector.period_key_for(bid, day2))
    exp = expected_deltas(boards_d2[bid], prevs[bid])
    ok([r["delta"] for r in rows] == exp and rows[0]["delta"] is None,
       f"{bid} 12-17 快照：首位新上榜、其余与自身上一期一致", [r["delta"] for r in rows[:6]])
ok(prevs["daily"] == {rid: idx + 1 for idx, rid in enumerate([2000] + base_ids[:19])}, "日榜上一期 = 12-16 的日榜快照（含它自己的新上榜）")
ok(prevs["weekly"] == {rid: idx + 1 for idx, rid in enumerate(base_ids)}, "周榜上一期 = W48 基线（12-16 与 12-17 同属 W51，只覆盖当周快照）")

print("[5] 各榜独立：改动日榜上一期，不影响其他榜")
snap_weekly = db.current_snapshot("weekly", "2026-W51")
snap_agent = db.current_snapshot("agent", "2026-12-17")
db.replace_snapshot("daily", "2026-12-16", [
    {"rank": j + 1, "repo_id": rid, "growth": 1, "delta": 0} for j, rid in enumerate(base_ids)
], day1.isoformat())
collector._write_snapshots(boards_d2, day2)
ok(db.current_snapshot("weekly", "2026-W51") == snap_weekly, "周榜快照不受影响")
ok(db.current_snapshot("agent", "2026-12-17") == snap_agent, "Agent 分类榜快照不受影响")
new_prev = db.previous_snapshot("daily", "2026-12-17")
ok(new_prev == {rid: idx + 1 for idx, rid in enumerate(base_ids)}, "日榜上一期变为被改写后的 12-16")
ok(db.current_snapshot("daily", "2026-12-17")[5]["delta"] == new_prev[boards_d2["daily"][5]["repo_id"]] - 6, "日榜 delta 按新的上一期重算")

print("[5.5] 跨榜互斥去重：周榜剔除日榜，月榜剔除日榜+周榜，不足顺延补位")
_fake = [{"repo_id": 100 + i, "full_name": f"r{i}", "stars": 1000 + i} for i in range(70)]
_fg = {f"r{i}": {"d1": 100 - i if i < 20 else 10, "d7": 1000 - i, "d30": 5000 - i} for i in range(70)}
_d = collector.rank_top(_fake, _fg, "d1", 20)
_d_ids = {it["repo_id"] for it in _d}
_w = collector.rank_top(_fake, _fg, "d7", 20, exclude_ids=_d_ids)
_w_ids = {it["repo_id"] for it in _w}
_m = collector.rank_top(_fake, _fg, "d30", 20, exclude_ids=_d_ids | _w_ids)
ok(len(_d) == 20 and len(_w) == 20 and len(_m) == 20, "三榜各 20 条满额")
ok(not (_d_ids & _w_ids) and not ((_d_ids | _w_ids) & {it["repo_id"] for it in _m}), "周榜与日榜 0 重合、月榜与日/周榜 0 重合")
ok(_w[0]["repo_id"] == 100 + 20, "周榜第 1 = 剔除日榜后的 d7 最高项目（第 21 名顺延上来）", _w[0])
_short = _fake[:5]
_sw = collector.rank_top(_short, _fg, "d7", 4, exclude_ids={100, 101})
ok([it["repo_id"] for it in _sw] == [102, 103, 104, 100], "剔除后不足 top_n 时按原指标顺延补位", [it["repo_id"] for it in _sw])
ok(db.current_snapshot("weekly", "2026-W51") == snap_weekly and db.current_snapshot("agent", "2026-12-17") == snap_agent, "未传入的榜单在 _write_snapshots 中保持不变")

print("[6] Star 历史涨星计算")
anchor = datetime(2026, 12, 17, tzinfo=timezone.utc).date()  # 周四（UTC）
sun_prev = datetime(2026, 12, 6, tzinfo=timezone.utc)
sun_cur = datetime(2026, 12, 13, tzinfo=timezone.utc)
hist = [
    {"week": int(sun_cur.timestamp()), "total": 10, "days": [1, 2, 3, 4, 0, 0, 0]},
    {"week": int(sun_prev.timestamp()), "total": 70, "days": [10, 10, 10, 10, 10, 10, 10]},
]
g = compute_gains(hist, anchor)
ok(g["d1"] == 4, "近 1 天 = 昨日（12-16）新增 4", g)
ok(g["d7"] == 4 + 3 + 2 + 1 + 10 + 10 + 10, "近 7 天 = 12-10..12-16 合计 40", g)
ok(g["d30"] == 10 + 70, "近 30 天：历史不足 30 天时按已有天数合计 80", g)
ok(window_gain(daily_counts(hist), 1, datetime(2026, 12, 16, tzinfo=timezone.utc).date()) == 3, "换基准日：以 12-16 为基准看 12-15 新增 3")
ok(compute_gains([], anchor) == {"d1": 0, "d7": 0, "d30": 0}, "无历史数据时全为 0")
ok(compute_spark(hist, anchor) == [10, 10, 10, 1, 2, 3, 4], "近 7 日柱：12-10..12-16 的每日新增（旧→新）", compute_spark(hist, anchor))
ok(compute_spark(hist, anchor)[-1] == g["d1"] and sum(compute_spark(hist, anchor)) == g["d7"], "柱状图与涨星同口径：末柱 = 近 1 天，总和 = 近 7 天")
ok(compute_spark([], anchor) == [0] * 7, "无历史数据时 7 根柱全为 0")

print("[7] payload 组装")
for i, rid in enumerate(base_ids[:3]):
    db.upsert_project({"repo_id": rid, "full_name": f"demo/repo{i}", "description": "An English description.",
                       "stars": 1234, "language": "Python", "topics": ["llm", "agent"], "pushed_at": "2026-12-16T00:00:00Z"})
db.set_meta("last_update", "2026-12-17T11:30:00+08:00")
db.set_meta("last_result", "ok")
# 涨星缓存 / 7 日柱 / 可玩性特征 / AI 分类
db.set_gains(base_ids[0], 1, 20, 50, 0.02, [1, 2, 3, 4, 5, 6, 7])
db.set_features(base_ids[0], {"demo": True, "local": False, "free": True, "ext": False, "app": True, "zh": True})
db.set_classification(base_ids[1], True, "rag", "test")
p = build_payload()
ok(p is not None and p["meta"]["demo"] is False, "meta.demo=False（实时数据）")
ok(len(p["boards"]) == 13 and set(p["rankings"].keys()) == set(BOARD_IDS), "13 个平级一级榜单（含「上升最快」「新星榜」），rankings 按 boardId 组织")
ok(all(p["rankings"][b] for b in BOARD_IDS), "13 个榜单都至少有 1 条已入库项目")
ok(p["boards"][1]["id"] == "weekly" and "note" in p["boards"][1] and p["boards"][2]["id"] == "monthly" and "note" in p["boards"][2]
   and "note" not in p["boards"][0], "payload 榜单 meta：周榜/月榜带剔除说明 note，日榜不带")
ok([b for b in p["boards"] if b["id"] == "rising"][0]["metric"] == "rate"
   and [b for b in p["boards"] if b["id"] == "newstar"][0]["metric"] == "rate"
   and [b for b in p["boards"] if b["id"] == "daily"][0]["metric"] == "growth",
   "payload 榜单 meta 带 metric（rising/newstar=rate，其余=growth）")
rate_boards = ("rising", "newstar")
ok(all("rate" in r for b in rate_boards for r in p["rankings"][b]) and all("rate" not in r for r in p["rankings"]["daily"]),
   "仅按涨速排名的榜单（rising / newstar）输出 rate 字段")
pj = p["projects"]["demo/repo0"]
ok(pj.get("spark") == [1, 2, 3, 4, 5, 6, 7] and pj.get("g7") == 20, "payload 项目带 7 日柱 spark 与近 7 天新增 g7", {k: pj.get(k) for k in ("spark", "g7")})
ok(pj.get("feat") == ["demo", "free", "app", "zh"], "payload 项目只输出为 true 的可玩性特征", pj.get("feat"))
ok(p["projects"]["demo/repo1"]["category"] == "rag" and "fixed" not in p["projects"]["demo/repo1"], "payload 分类直接取 AI 判定结果，不再带人工纠错字段")
ok("features" in p and p["features"]["keys"][0] == "demo" and len(p["features"]["keys"]) == 6, "payload 带可玩性特征目录（6 个 key + 中文名/说明）")
ok("changes" in p and set(p["changes"]) == set(BOARD_IDS), "payload 为全部榜单输出「变化播报」结构")
ch_daily = p["changes"]["daily"]
ok(ch_daily["total"] == len(p["rankings"]["daily"]) and ch_daily["prevCount"] == 20 and ch_daily["new"] == sum(1 for r in p["rankings"]["daily"] if r["delta"] is None), "变化播报：新上榜数与快照 delta 一致、prevCount 来自本榜上一期", ch_daily)
ok(p["meta"]["libraryCount"] == len(p["projects"]) and len(p["projects"]) >= 3, "payload 输出全库 AI 项目（libraryCount）")
rising_d1 = base_ids[3:] + base_ids[:3]  # 12-16 上升最快榜 = 第 3 档轮转（无新上榜）
ok(db.previous_snapshot("rising", "2026-12-17") == {rid: idx + 1 for idx, rid in enumerate(rising_d1)}, "上升最快榜的上一期 = 自己 12-16 的快照（按日换期）")
ok(all(r["id"] in p["projects"] for rows in p["rankings"].values() for r in rows), "榜单里的项目都存在于 projects（未入库项目不输出空卡片）")
exp_rank = {}
for b in BOARD_IDS:
    rows = db.current_snapshot(b, db.latest_snapshot(b)[0])
    exp_rank[b] = []
    for r in rows:
        for i in range(3):
            if r["repo_id"] == base_ids[i]:
                item = {"id": f"demo/repo{i}", "growth": r["growth"], "delta": r["delta"]}
                if b in rate_boards:
                    item["rate"] = round(r["growth"] / max(1, 1234 - r["growth"]), 4)
                exp_rank[b].append(item)
ok(p["rankings"] == exp_rank, "各榜输出条目的 growth / delta 与其独立快照完全一致")
emp = p["projects"].get("demo/repo0") or {}
ok(len(emp.get("tags", [])) == 3 and emp.get("desc") == "An English description.", "缺 LLM 摘要/标签时：desc 回退英文原简介、tags 按 topics/语言兜底 3 个", emp.get("tags"))
ok(p["languages"].get("Python", "").startswith("#"), "语言配色表随项目语言生成", p["languages"])

print()
if failures:
    print(f"FAILURES: {failures}")
    raise SystemExit(1)
print("ALL BACKEND CHECKS PASSED")
