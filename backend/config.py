"""配置加载：读取项目根目录的 .env（仅设置尚未存在于环境中的键）。"""
from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent


def load_dotenv(path: Path | None = None) -> None:
    path = path or (BASE_DIR / ".env")
    if not path.exists():
        return
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip().strip('"').strip("'")
        if key and key not in os.environ:
            os.environ[key] = value


load_dotenv()


def _int(name: str, default: int) -> int:
    try:
        return int(os.environ.get(name, "") or default)
    except ValueError:
        return default


@dataclass
class Settings:
    github_token: str = field(default_factory=lambda: os.environ.get("GITHUB_TOKEN", "").strip())
    llm_api_key: str = field(default_factory=lambda: os.environ.get("LLM_API_KEY", "").strip())
    llm_base_url: str = field(default_factory=lambda: (os.environ.get("LLM_BASE_URL", "") or "https://api.deepseek.com").strip().rstrip("/"))
    llm_model: str = field(default_factory=lambda: (os.environ.get("LLM_MODEL", "") or "deepseek-chat").strip())
    cooldown_hours: float = field(default_factory=lambda: float(os.environ.get("REFRESH_COOLDOWN_HOURS", "") or 6))
    auto_update_at: str = field(default_factory=lambda: (os.environ.get("AUTO_UPDATE_AT", "") or "04:30").strip())
    top_n: int = field(default_factory=lambda: _int("TOP_N", 20))
    port: int = field(default_factory=lambda: _int("PORT", 8000))
    db_path: Path = field(default_factory=lambda: Path(os.environ.get("AIHN_DB_PATH", "") or (BASE_DIR / "data" / "aihn.db")))
    timezone_offset_hours: int = 8  # 展示统一用北京时间（UTC+8）

    @property
    def llm_enabled(self) -> bool:
        return bool(self.llm_api_key)

    @property
    def github_enabled(self) -> bool:
        return bool(self.github_token)


settings = Settings()
