"""Stage: discover — execute search queries with geo templates, dedupe, and prior ranking."""

from __future__ import annotations

from typing import Any

from fi_ai.evidence.schemas import SourceType
from fi_ai.research.orchestrator import RunContext
from fi_ai.research.search import (
    SearchProvider,
    SearchResult,
    build_geo_queries,
    default_search_provider,
    rank_and_dedupe,
)

DEFAULT_MAX_QUERIES = 12


def run(ctx: RunContext) -> None:
    """Run search queries from planned tasks, dedupe URLs, and rank by source-class prior."""
    provider: SearchProvider | None = getattr(ctx, "search_provider", None) or default_search_provider()
    tasks: list[dict[str, Any]] = list(getattr(ctx, "planned_tasks", []) or [])
    geography: list[str] = list(getattr(ctx, "geography", []) or [])
    max_queries: int = int(getattr(ctx, "max_search_queries", DEFAULT_MAX_QUERIES))

    if provider is None or not tasks:
        ctx.publish({"type": "stage.progress", "stage": "discover", "note": "no_provider_or_tasks", "urls": 0})
        return

    raw_results: list[SearchResult] = []
    queries_executed = 0

    for task in tasks:
        if task.get("task_type") != "search":
            continue
        base_query = str(task.get("query") or "").strip()
        if not base_query:
            continue
        try:
            source_class = SourceType(str(task.get("source_class") or "other"))
        except ValueError:
            source_class = SourceType.OTHER

        for geo_query in build_geo_queries(base_query, geography):
            if queries_executed >= max_queries:
                break
            results = provider.search(
                geo_query,
                geography=geography,
                source_class=source_class,
                max_results=5,
            )
            raw_results.extend(results)
            queries_executed += 1
        if queries_executed >= max_queries:
            break

    ranked = rank_and_dedupe(raw_results)
    ctx.discovered_results = ranked
    ctx.discovered_urls = [r.url for r in ranked]

    ctx.publish(
        {
            "type": "stage.progress",
            "stage": "discover",
            "queries_executed": queries_executed,
            "urls": len(ctx.discovered_urls),
        }
    )
