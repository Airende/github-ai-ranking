"""DeepSeek（OpenAI 兼容接口）调用封装：AI 判定 / 主分类 / 中文摘要与辅助标签。

所有结果都会按 repo_id 缓存在 SQLite（见 db.py），已成功处理过的项目不会重复调用。
接口异常时抛出 LLMError，由上层做降级。
"""
from __future__ import annotations

import json
import logging
import re
import time

import httpx

from .catalog import CATEGORY_HINTS, CATEGORY_IDS, PLAY_FEATURES, PLAY_FEATURE_KEYS

log = logging.getLogger("aihn.llm")


class LLMError(RuntimeError):
    pass


def _extract_json(text: str) -> dict:
    text = (text or "").strip()
    if text.startswith("```"):
        text = re.sub(r"^```[a-zA-Z]*\s*", "", text)
        text = re.sub(r"\s*```$", "", text)
    try:
        return json.loads(text)
    except Exception:  # noqa: BLE001
        m = re.search(r"\{.*\}", text, re.S)
        if m:
            return json.loads(m.group(0))
        raise


class LLMClient:
    def __init__(self, api_key: str, base_url: str, model: str, timeout: float = 90.0):
        self.api_key = api_key
        self.base_url = base_url.rstrip("/")
        self.model = model
        self._client = httpx.Client(timeout=timeout)
        self._last_call = 0.0

    def enabled(self) -> bool:
        return bool(self.api_key)

    def chat(self, messages: list[dict], max_tokens: int = 1024, temperature: float = 0.2,
             json_mode: bool = True, retries: int = 3) -> str:
        if not self.api_key:
            raise LLMError("未配置 LLM_API_KEY")
        payload: dict = {
            "model": self.model,
            "messages": messages,
            "max_tokens": max_tokens,
            "temperature": temperature,
            "stream": False,
        }
        if json_mode:
            payload["response_format"] = {"type": "json_object"}
        headers = {"Authorization": f"Bearer {self.api_key}", "Content-Type": "application/json"}
        last: Exception | None = None
        for i in range(retries):
            try:
                # 轻微限速，避免并发下触发服务端 429
                gap = 0.35 - (time.time() - self._last_call)
                if gap > 0:
                    time.sleep(gap)
                self._last_call = time.time()
                r = self._client.post(f"{self.base_url}/chat/completions", headers=headers, json=payload)
                if r.status_code in (429, 500, 502, 503, 504):
                    time.sleep(2 * (i + 1))
                    last = LLMError(f"HTTP {r.status_code}: {r.text[:200]}")
                    continue
                r.raise_for_status()
                data = r.json()
                return data["choices"][0]["message"].get("content") or ""
            except Exception as exc:  # noqa: BLE001
                last = exc
                time.sleep(1.5 * (i + 1))
        raise LLMError(str(last))


# ---------------- 第一阶段：AI 判定 + 主分类 ----------------

def build_classify_messages(repos: list[dict]) -> list[dict]:
    lines = []
    for r in repos:
        desc = (r.get("description") or "").replace("\n", " ")[:240]
        topics = ",".join(r.get("topics") or [])[:120]
        lines.append(json.dumps({
            "full_name": r["full_name"], "desc": desc, "topics": topics,
            "lang": r.get("language") or "", "stars": r.get("stars") or 0,
        }, ensure_ascii=False))
    hints = "\n".join(f"- {k}: {v}" for k, v in CATEGORY_HINTS.items())
    system = (
        "你是 AI 开源项目分类助手。对给定的每个 GitHub 仓库，判断它是否属于 AI 领域项目，"
        "并从 8 个分类中选出唯一的主分类。\n分类标准：\n" + hints + "\n"
        "判定规则：\n"
        "1. 仓库核心功能与 AI/LLM/机器学习/智能体/生成式模型相关才算 is_ai=true；"
        "纯前端模板、通用工具、与 AI 无关的普通软件、纯 Awesome 导航（非 AI 主题）判 false。\n"
        "2. 学习资料/精选合集包括 AI 教程、课程、Awesome 列表、提示词指南、最佳实践示例库。\n"
        "3. 只能从上述 8 个分类 id 中选一个；若确属 AI 但不完全贴合，选最接近的一类。\n"
        "4. 只输出 JSON：{\"items\": [{\"full_name\": \"owner/repo\", \"is_ai\": true, \"category\": \"agent\"}]}，"
        "is_ai=false 时 category 输出空字符串。输入多少个仓库就输出多少项，full_name 必须原样返回。"
    )
    user = "待判定仓库：\n" + "\n".join(lines)
    return [{"role": "system", "content": system}, {"role": "user", "content": user}]


def classify_repos(client: LLMClient, repos: list[dict], batch_size: int = 20) -> dict[str, dict]:
    """返回 {full_name: {is_ai, category}}；失败的批次不抛异常，仅记日志。"""
    out: dict[str, dict] = {}
    for start in range(0, len(repos), batch_size):
        batch = repos[start:start + batch_size]
        try:
            content = client.chat(build_classify_messages(batch), max_tokens=1600, temperature=0.1)
            data = _extract_json(content)
            items = data.get("items") or data.get("results") or []
            for it in items:
                name = str(it.get("full_name", "")).strip()
                if not name:
                    continue
                is_ai = bool(it.get("is_ai"))
                cat = str(it.get("category", "")).strip().lower()
                if not is_ai or cat not in CATEGORY_IDS:
                    if is_ai:
                        cat = cat if cat in CATEGORY_IDS else ""
                    else:
                        cat = ""
                out[name] = {"is_ai": is_ai and cat != "", "category": cat}
            log.info("classify batch %d-%d -> %d items", start, start + len(batch), len(items))
        except Exception as exc:  # noqa: BLE001
            log.warning("classify batch %d failed: %s", start, exc)
        time.sleep(0.15)
    return out


# ---------------- 第二阶段：中文摘要 + 辅助标签 ----------------

def build_summary_messages(repos: list[dict]) -> list[dict]:
    lines = []
    for r in repos:
        lines.append(json.dumps({
            "full_name": r["full_name"],
            "desc": (r.get("description") or "").replace("\n", " ")[:400],
            "lang": r.get("language") or "",
            "topics": ",".join(r.get("topics") or [])[:160],
        }, ensure_ascii=False))
    system = (
        "你是 AI 开源项目编辑。为给定的每个 GitHub 仓库写一段面向普通中文读者的项目简介和 3 个辅助标签。\n"
        "要求：\n"
        "1. 简介用简体中文，95–140 个汉字（含标点），2 到 3 句话，像给不太懂技术的朋友讲明白：\n"
        "   - 第一句：它是做什么的、给谁用（用大白话讲，不要堆术语）；\n"
        "   - 第二句：核心能力或亮点，尽量带一个具体使用场景或怎么用；\n"
        "   - 第三句（可选）：项目形态或上手门槛（命令行工具、网页应用、浏览器插件、要不要自己配模型或 API 等）。\n"
        "2. 必须保留的专有名词（如 MCP、RAG、LoRA、Agent）要顺手用半句话解释它是干什么的。\n"
        "3. 不要以「这是一个」「该项目」「本仓库」「它」开头，不要复述仓库名；不要编造 Star 数、排名、基准成绩等未提供的数据；"
        "不要用『最强』『革命性』『颠覆』这类空泛吹捧词。\n"
        "4. tags 是恰好 3 个简短中文标签（每个 2–8 个字），覆盖用途、形态或技术特点。\n"
        "5. 只输出 JSON：{\"items\": [{\"full_name\": \"owner/repo\", \"desc\": \"中文简介\", \"tags\": [\"标签1\",\"标签2\",\"标签3\"]}]}，"
        "输入多少个仓库就输出多少项，full_name 必须原样返回。"
    )
    user = "待撰写仓库：\n" + "\n".join(lines)
    return [{"role": "system", "content": system}, {"role": "user", "content": user}]


def _clean_summary(text: str) -> str:
    text = re.sub(r"\s+", " ", str(text or "")).strip()
    text = text.strip("「」\"' ")
    # 控制长度：保留 156 字以内（优先在句号/分号处截断）；过短或为空视为失败
    chars = list(text)
    if len(chars) > 156:
        cut = "".join(chars[:156])
        for sep in ("。", "；", "！", "？"):
            idx = cut.rfind(sep)
            if idx >= 85:
                return cut[:idx + 1]
        return "".join(chars[:150])
    return text


def summarize_repos(client: LLMClient, repos: list[dict], batch_size: int = 6) -> dict[str, dict]:
    """返回 {full_name: {desc, tags}}。摘要不合格的条目会被丢弃（上层自动降级）。"""
    out: dict[str, dict] = {}
    for start in range(0, len(repos), batch_size):
        batch = repos[start:start + batch_size]
        try:
            content = client.chat(build_summary_messages(batch), max_tokens=3000, temperature=0.5)
            data = _extract_json(content)
            for it in data.get("items") or data.get("results") or []:
                name = str(it.get("full_name", "")).strip()
                desc = _clean_summary(it.get("desc") or it.get("summary") or "")
                # 标签不按字符硬截断（避免出现 "Claude Cod" 这种半截词），只做长度上限校验
                tags = [str(t).strip() for t in (it.get("tags") or []) if str(t).strip()][:3]
                has_zh = bool(re.search(r"[\u4e00-\u9fff]", desc))
                tags_ok = len(tags) == 3 and all(1 <= len(t) <= 16 for t in tags) and any(
                    re.search(r"[\u4e00-\u9fff]", t) for t in tags)
                if name and 80 <= len(desc) <= 160 and has_zh and tags_ok:
                    out[name] = {"desc": desc, "tags": tags}
                elif name:
                    log.warning("summary rejected for %s: len=%d zh=%s tags=%s", name, len(desc), has_zh, tags)
            log.info("summary batch %d-%d -> %d items", start, start + len(batch), len(data.get("items") or []))
        except Exception as exc:  # noqa: BLE001
            log.warning("summary batch %d failed: %s", start, exc)
        time.sleep(0.15)
    return out


# ---------------- 第三阶段：可玩性特征（读 README 打标） ----------------

def build_features_messages(repos: list[dict]) -> list[dict]:
    lines = []
    for r in repos:
        readme = (r.get("readme") or "").replace("\r", "")
        lines.append(json.dumps({
            "full_name": r["full_name"],
            "desc": (r.get("description") or "")[:300],
            "topics": ",".join(r.get("topics") or [])[:120],
            "readme": readme[:2200],
        }, ensure_ascii=False))
    feats = "\n".join(f"- {f['key']}（{f['name']}）：{f['desc']}" for f in PLAY_FEATURES)
    system = (
        "你是 AI 开源项目编辑，要为每个 GitHub 仓库判断「好不好玩、好不好上手」的可玩性特征。\n"
        "根据给出的描述与 README 摘录，对以下 6 个特征分别判断 true/false（宁可保守，不确定就 false）：\n"
        + feats + "\n"
        "判定规则：\n"
        "1. 只依据提供的 README 与描述，不要凭仓库名猜测，不要编造。\n"
        "2. demo 看是否有可点击体验的在线地址或本身就是网页应用；仅截图/GIF 不算 demo。\n"
        "3. local 看是否有明确安装使用方式（pip/npm/docker/下载客户端等）；纯教程、纯 Awesome 列表、纯论文判 false。\n"
        "4. free 看核心功能是否免 API Key / 免付费账号（本地开源模型、免费在线服务都算 true）。\n"
        "5. ext 仅限浏览器扩展、IDE 插件、MCP 服务/客户端、CLI 工具这几种形态。\n"
        "6. app 是给普通用户直接用的完整产品；SDK、库、框架、教程判 false。\n"
        "7. zh 看界面/文档是否中文，或明确面向中文场景。\n"
        "只输出 JSON：{\"items\": [{\"full_name\": \"owner/repo\", "
        + "".join(f"\"{k}\": true/false" for k in PLAY_FEATURE_KEYS)
        + "}]}，输入多少个仓库就输出多少项，full_name 原样返回。"
    )
    user = "待判断仓库：\n" + "\n".join(lines)
    return [{"role": "system", "content": system}, {"role": "user", "content": user}]


def extract_features(client: LLMClient, repos: list[dict], batch_size: int = 5) -> dict[str, dict]:
    """返回 {full_name: {demo, local, free, ext, app, zh}}；失败批次丢弃由上层重试。"""
    out: dict[str, dict] = {}
    for start in range(0, len(repos), batch_size):
        batch = repos[start:start + batch_size]
        try:
            content = client.chat(build_features_messages(batch), max_tokens=900, temperature=0.1)
            data = _extract_json(content)
            for it in data.get("items") or data.get("results") or []:
                name = str(it.get("full_name", "")).strip()
                if not name:
                    continue
                out[name] = {k: bool(it.get(k)) for k in PLAY_FEATURE_KEYS}
            log.info("features batch %d-%d -> %d items", start, start + len(batch), len(data.get("items") or []))
        except Exception as exc:  # noqa: BLE001
            log.warning("features batch %d failed: %s", start, exc)
        time.sleep(0.15)
    return out
