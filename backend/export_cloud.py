"""导出云端站点所需的静态数据快照：ranking.json（前端榜单 payload）与 status.json。"""
from __future__ import annotations

import json
import sys
from pathlib import Path

from . import db
from .main import build_payload


def main(out_dir: str) -> None:
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    payload = build_payload()
    if payload is None:
        raise SystemExit("没有可用的真实数据（请先在本地完成一次采集更新）")
    (out / "ranking.json").write_text(
        json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8"
    )
    status = {
        "cloud": True,
        "updating": False,
        "lastUpdate": db.get_meta("last_update"),
        "lastResult": db.get_meta("last_result") or "ok",
        "lastError": db.get_meta("last_error") or "",
        "counts": db.count_projects(),
    }
    (out / "status.json").write_text(
        json.dumps(status, ensure_ascii=False, separators=(",", ":")), encoding="utf-8"
    )
    print(
        f"已导出 ranking.json（{len(payload['projects'])} 个项目，"
        f"{len(payload['rankings'])} 个榜单）与 status.json"
    )


if __name__ == "__main__":
    target = sys.argv[1] if len(sys.argv) > 1 else "cloudflare/public/data"
    main(target)
