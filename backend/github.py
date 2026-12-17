"""GitHub 数据采集：Trending 页面解析 + REST API 客户端。"""
from __future__ import annotations

import html as H
import logging
import re
import time
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import quote

import httpx

from .catalog import TRENDING_LANGUAGES

log = logging.getLogger("aihn.github")

UA = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/131.0 Safari/537.36"
)


def _strip_tags(s: str) -> str:
    return H.unescape(re.sub(r"<[^>]+>", "", s)).strip()


def parse_trending(page: str) -> list[dict]:
    """解析 GitHub Trending 页面，返回 [{full_name, description, language, stars, gain}]。"""
    out: list[dict] = []
    for art in re.findall(r'<article class="Box-row">(.*?)</article>', page, re.S):
        m = re.search(r'<h2[^>]*>\s*<a[^>]*href="/([^"/]+)/([^"/]+)"', art)
        if not m:
            continue
        full = f"{m.group(1)}/{m.group(2)}"
        dm = re.search(r'<p class="col-9[^"]*"[^>]*>(.*?)</p>', art, re.S)
        desc = _strip_tags(dm.group(1)) if dm else ""
        lm = re.search(r'itemprop="programmingLanguage">([^<]+)<', art)
        lang = _strip_tags(lm.group(1)) if lm else ""
        sm = re.search(r'stargazers[^>]*>\s*([\d,]+)\s*<', art) or re.search(
            r'/stargazers"[^>]*>\s*(?:<[^>]+>\s*)*([\d,]+)', art
        )
        stars = int(sm.group(1).replace(",", "")) if sm else None
        gm = re.search(
            r'float-sm-right[^>]*>\s*(?:<[^>]+>\s*)*([\d,]+)\s+stars?\s+(today|this week|this month)', art
        )
        gain = int(gm.group(1).replace(",", "")) if gm else None
        out.append({
            "full_name": full,
            "description": desc,
            "language": lang,
            "stars": stars or 0,
            "gain": gain,
        })
    return out


class GitHubClient:
    def __init__(self, token: str = "", timeout: float = 25.0):
        headers = {"User-Agent": UA, "Accept": "application/vnd.github+json",
                   "X-GitHub-Api-Version": "2022-11-28"}
        if token:
            headers["Authorization"] = f"Bearer {token}"
        self.token = token
        self._api = httpx.Client(base_url="https://api.github.com", headers=headers,
                                 timeout=timeout, follow_redirects=True)
        self._web = httpx.Client(base_url="https://github.com",
                                 headers={"User-Agent": UA, "Accept-Language": "en-US,en;q=0.9"},
                                 timeout=timeout, follow_redirects=True)
        self._last_search = 0.0
        self._repo_cache: dict[str, dict] = {}

    def close(self) -> None:
        self._api.close()
        self._web.close()

    # ---------------- 通用重试 ----------------
    @staticmethod
    def _retry(fn, attempts: int = 4, base: float = 1.2):
        last_exc: Exception | None = None
        for i in range(attempts):
            try:
                return fn()
            except Exception as exc:  # noqa: BLE001
                last_exc = exc
                if i < attempts - 1:
                    time.sleep(base * (2 ** i) * 0.5)
        raise last_exc  # type: ignore[misc]

    # ---------------- Trending ----------------
    def fetch_trending(self, since: str, language: str | None = None) -> list[dict]:
        path = "/trending" + (f"/{quote(language, safe='')}" if language else "")
        params = {"since": since}

        def _do():
            r = self._web.get(path, params=params)
            r.raise_for_status()
            return r.text

        page = self._retry(_do)
        items = parse_trending(page)
        if not items and "Box-row" not in page:
            raise RuntimeError(f"Trending 页面结构异常：{path}?since={since}")
        return items

    def fetch_all_trending(self, since: str, workers: int = 5) -> dict[str, dict]:
        """抓取某周期下所有语言页，合并去重；同一仓库取各语言页里最大的 gain。"""
        merged: dict[str, dict] = {}
        langs = TRENDING_LANGUAGES

        def one(lang):
            try:
                return lang, self.fetch_trending(since, lang)
            except Exception as exc:  # noqa: BLE001
                log.warning("trending %s/%s failed: %s", since, lang, exc)
                return lang, []

        with ThreadPoolExecutor(max_workers=workers) as ex:
            for lang, items in ex.map(one, langs):
                for it in items:
                    cur = merged.get(it["full_name"])
                    if cur is None:
                        it["source_lang_page"] = lang or "all"
                        merged[it["full_name"]] = it
                    elif (it["gain"] or 0) > (cur["gain"] or 0):
                        cur["gain"] = it["gain"]
                        if not cur["language"]:
                            cur["language"] = it["language"]
        return merged

    # ---------------- REST API ----------------
    def rate_limit(self) -> dict:
        r = self._api.get("/rate_limit")
        r.raise_for_status()
        return r.json()["resources"]

    def get_repo(self, full_name: str) -> dict | None:
        if full_name in self._repo_cache:
            return self._repo_cache[full_name]
        full_name = full_name.strip("/")

        def _do():
            r = self._api.get(f"/repos/{full_name}")
            if r.status_code == 404:
                return None
            if r.status_code == 403 or r.status_code == 429:
                reset = r.headers.get("x-ratelimit-reset")
                wait = max(1, min(60, int(reset or 0) - int(time.time()) + 1))
                time.sleep(min(wait, 30))
                r.raise_for_status()
            r.raise_for_status()
            return r.json()

        data = self._retry(_do, attempts=3)
        if data is not None:
            self._repo_cache[full_name] = data
        return data

    def get_star_history(self, full_name: str, weeks: int = 6) -> list[dict]:
        """读取仓库按周聚合的 Star 历史（含每天新增数），返回最新在前。"""
        full_name = full_name.strip("/")

        def _do():
            r = self._api.get(f"/repos/{full_name}/stargazers/history",
                              params={"per_page": weeks, "page": 1},
                              headers={"X-GitHub-Api-Version": "2026-03-10"})
            if r.status_code in (403, 429):
                reset = r.headers.get("x-ratelimit-reset")
                wait = max(1, min(30, int(reset or 0) - int(time.time()) + 1))
                time.sleep(min(wait, 30))
            r.raise_for_status()
            data = r.json()
            return data if isinstance(data, list) else []

        return self._retry(_do, attempts=3)

    def get_readme(self, full_name: str, max_chars: int = 8000) -> str:
        """读取仓库 README 原文（Markdown/文本），没有 README 返回空字符串。"""
        full_name = full_name.strip("/")

        def _do():
            r = self._api.get(f"/repos/{full_name}/readme",
                              headers={"Accept": "application/vnd.github.raw+json"})
            if r.status_code == 404:
                return ""
            if r.status_code in (403, 429):
                reset = r.headers.get("x-ratelimit-reset")
                wait = max(1, min(30, int(reset or 0) - int(time.time()) + 1))
                time.sleep(min(wait, 30))
            r.raise_for_status()
            return r.text or ""

        text = self._retry(_do, attempts=3)
        return text[:max_chars]

    def search_repos(self, query: str, sort: str = "stars", per_page: int = 50) -> list[dict]:
        # Search API 限额更低（认证 30 次/分钟），串行 + 间隔 2.2 秒
        wait = 2.3 - (time.time() - self._last_search)
        if wait > 0:
            time.sleep(wait)

        def _do():
            r = self._api.get("/search/repositories", params={
                "q": query, "sort": sort, "order": "desc", "per_page": per_page})
            if r.status_code in (403, 429):
                reset = r.headers.get("x-ratelimit-reset")
                sleep = max(2, min(30, int(reset or 0) - int(time.time()) + 1))
                time.sleep(sleep)
                r.raise_for_status()
            r.raise_for_status()
            return r.json().get("items", [])

        self._last_search = time.time()
        items = self._retry(_do, attempts=3, base=3)
        self._last_search = time.time()
        for it in items:
            self._repo_cache[it["full_name"]] = it
        return items
