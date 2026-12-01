"""Search layer: SearchProvider interface, Tavily/Exa adapters, geo templates, dedupe & prior ranking."""

from __future__ import annotations

import os
from datetime import date
from typing import Protocol
from urllib.parse import parse_qsl, urlencode, urlparse, urlunparse

import httpx
from pydantic import BaseModel, Field

from fi_ai.evidence.schemas import SourceType

# Prior weights per source class (higher = more authoritative).
SOURCE_CLASS_PRIOR: dict[SourceType, float] = {
    SourceType.GOVERNMENT: 1.00,
    SourceType.FILING: 0.95,
    SourceType.ACADEMIC: 0.92,
    SourceType.INDUSTRY_REPORT: 0.85,
    SourceType.OFFICIAL_SITE: 0.80,
    SourceType.DEVELOPER: 0.72,
    SourceType.NEWS: 0.68,
    SourceType.REVIEW: 0.62,
    SourceType.JOB_POSTING: 0.58,
    SourceType.SEARCH_TREND: 0.55,
    SourceType.COMMUNITY: 0.48,
    SourceType.USER_UPLOAD: 0.45,
    SourceType.OTHER: 0.40,
}

_STRIP_PARAMS = frozenset({"utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "ref", "fbclid", "gclid"})


class SearchResult(BaseModel):
    url: str
    title: str | None = None
    snippet: str = ""
    publisher: str | None = None
    published_at: date | None = None
    source_type: SourceType = SourceType.OTHER
    score: float = Field(ge=0.0, le=1.0, default=0.5)


class SearchProvider(Protocol):
    def search(
        self,
        query: str,
        *,
        geography: list[str] | None = None,
        source_class: SourceType = SourceType.OTHER,
        max_results: int = 5,
    ) -> list[SearchResult]: ...


def canonicalize_url(url: str) -> str:
    """Normalize URL for deduplication (strip fragments, tracking params, trailing slash)."""
    parsed = urlparse(url.strip())
    scheme = (parsed.scheme or "https").lower()
    netloc = parsed.netloc.lower()
    path = parsed.path.rstrip("/") or "/"
    filtered_query = urlencode([(k, v) for k, v in parse_qsl(parsed.query) if k.lower() not in _STRIP_PARAMS])
    return urlunparse((scheme, netloc, path, "", filtered_query, ""))


def build_geo_queries(query: str, geography: list[str] | None = None) -> list[str]:
    """Generate geography-aware query variants with UAE and India first-class support."""
    geos = [g.strip() for g in (geography or []) if g.strip()]
    if not geos:
        return [query]

    queries: list[str] = []
    for geo in geos:
        lower = geo.casefold()
        if lower in {"uae", "united arab emirates", "dubai", "abu dhabi"}:
            queries.append(f"{query} UAE Dubai")
        elif lower in {"india", "in", "bengaluru", "bangalore", "mumbai", "delhi"}:
            queries.append(f"{query} India")
        else:
            queries.append(f"{query} {geo}")
    return list(dict.fromkeys(queries))


def infer_source_type(url: str, default: SourceType = SourceType.OTHER) -> SourceType:
    host = urlparse(url).netloc.lower()
    if host.endswith((".gov", ".gov.ae", ".gov.in")) or ".gov." in host:
        return SourceType.GOVERNMENT
    if any(d in host for d in ("sec.gov", "mca.gov.in", "difc.ae")):
        return SourceType.FILING
    if any(d in host for d in ("arxiv.org", "scholar.google", "ieee.org", "acm.org", "edu")):
        return SourceType.ACADEMIC
    if any(d in host for d in ("github.com", "stackoverflow.com", "docs.")):
        return SourceType.DEVELOPER
    if any(d in host for d in ("reddit.com", "news.ycombinator.com", "quora.com")):
        return SourceType.COMMUNITY
    if any(d in host for d in ("g2.com", "capterra.com", "trustpilot.com")):
        return SourceType.REVIEW
    if any(d in host for d in ("reuters.com", "bloomberg.com", "techcrunch.com", "economictimes", "khaleejtimes", "gulfnews")):
        return SourceType.NEWS
    return default


def rank_and_dedupe(results: list[SearchResult]) -> list[SearchResult]:
    """Deduplicate by canonical URL and rank by source-class prior * relevance score."""
    best_by_url: dict[str, SearchResult] = {}
    for item in results:
        canon = canonicalize_url(item.url)
        prior = SOURCE_CLASS_PRIOR.get(item.source_type, 0.4)
        weighted = round(0.6 * prior + 0.4 * item.score, 4)
        candidate = item.model_copy(update={"url": canon, "score": min(1.0, weighted)})
        existing = best_by_url.get(canon)
        if existing is None or candidate.score > existing.score:
            best_by_url[canon] = candidate
    return sorted(best_by_url.values(), key=lambda r: r.score, reverse=True)


class TavilyProvider:
    """Tavily search API adapter."""

    def __init__(self, api_key: str | None = None, *, timeout_s: float = 15.0) -> None:
        self._api_key = api_key or os.getenv("TAVILY_API_KEY", "")
        self._timeout_s = timeout_s

    def search(
        self,
        query: str,
        *,
        geography: list[str] | None = None,
        source_class: SourceType = SourceType.OTHER,
        max_results: int = 5,
    ) -> list[SearchResult]:
        if not self._api_key:
            raise RuntimeError("TAVILY_API_KEY is not configured")
        resp = httpx.post(
            "https://api.tavily.com/search",
            json={"api_key": self._api_key, "query": query, "max_results": max_results},
            timeout=self._timeout_s,
        )
        resp.raise_for_status()
        items = resp.json().get("results", [])
        return [
            SearchResult(
                url=item["url"],
                title=item.get("title"),
                snippet=item.get("content", ""),
                publisher=urlparse(item["url"]).netloc,
                source_type=infer_source_type(item["url"], source_class),
                score=float(item.get("score", 0.6)),
            )
            for item in items
            if item.get("url")
        ]


class ExaProvider:
    """Exa neural search API adapter."""

    def __init__(self, api_key: str | None = None, *, timeout_s: float = 15.0) -> None:
        self._api_key = api_key or os.getenv("EXA_API_KEY", "")
        self._timeout_s = timeout_s

    def search(
        self,
        query: str,
        *,
        geography: list[str] | None = None,
        source_class: SourceType = SourceType.OTHER,
        max_results: int = 5,
    ) -> list[SearchResult]:
        if not self._api_key:
            raise RuntimeError("EXA_API_KEY is not configured")
        resp = httpx.post(
            "https://api.exa.ai/search",
            headers={"x-api-key": self._api_key},
            json={"query": query, "numResults": max_results, "contents": {"text": {"maxCharacters": 800}}},
            timeout=self._timeout_s,
        )
        resp.raise_for_status()
        items = resp.json().get("results", [])
        return [
            SearchResult(
                url=item["url"],
                title=item.get("title"),
                snippet=item.get("text", ""),
                publisher=urlparse(item["url"]).netloc,
                source_type=infer_source_type(item["url"], source_class),
                score=float(item.get("score", 0.65)),
            )
            for item in items
            if item.get("url")
        ]


class FixtureSearchProvider:
    """Deterministic search provider backed by recorded fixtures for tests."""

    def __init__(self, fixtures: dict[str, list[SearchResult]] | list[SearchResult]) -> None:
        self._fixtures = fixtures

    def search(
        self,
        query: str,
        *,
        geography: list[str] | None = None,
        source_class: SourceType = SourceType.OTHER,
        max_results: int = 5,
    ) -> list[SearchResult]:
        if isinstance(self._fixtures, list):
            return self._fixtures[:max_results]
        if query in self._fixtures:
            return self._fixtures[query][:max_results]
        q_lower = query.casefold()
        for key, items in self._fixtures.items():
            if key.casefold() in q_lower or q_lower in key.casefold():
                return items[:max_results]
        # Fallback: return first fixture bucket if available
        for items in self._fixtures.values():
            return items[:max_results]
        return []


def default_search_provider() -> SearchProvider | None:
    if os.getenv("TAVILY_API_KEY"):
        return TavilyProvider()
    if os.getenv("EXA_API_KEY"):
        return ExaProvider()
    return None
