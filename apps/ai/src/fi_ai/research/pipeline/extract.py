"""Stage: extract — extract structured evidence with a hard verbatim-quote gate."""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Any
from urllib.parse import urlparse
from uuid import UUID, uuid5

from pydantic import BaseModel, ConfigDict

from fi_ai.evidence.schemas import ExtractedEvidence, SourceType
from fi_ai.llm.router import complete_structured, model_for
from fi_ai.prompts.registry import load_prompt
from fi_ai.research.orchestrator import RunContext, _is_valid_uuid
from fi_ai.research.search import infer_source_type

_NAMESPACE = UUID("8b7d4c9f-2a1e-4b3c-9d0e-5f6a7b8c9d0e")


class ExtractBatch(BaseModel):
    model_config = ConfigDict(extra="forbid")
    items: list[ExtractedEvidence] = []


def normalize_whitespace(text: str) -> str:
    return " ".join(text.split())


def is_verbatim_quote(quote: str, snapshot_text: str) -> bool:
    """Return True iff whitespace-normalized quote is a verbatim substring of snapshot_text."""
    q = normalize_whitespace(quote)
    doc = normalize_whitespace(snapshot_text)
    if not q or not doc:
        return False
    return q in doc


def _default_embed(texts: list[str]) -> list[list[float]]:
    if not texts:
        return []
    import litellm

    resp = litellm.embedding(model=model_for("embed_evidence"), input=texts)
    return [list(item["embedding"]) for item in resp.data]


def run(ctx: RunContext) -> None:
    """Extract evidence from fetched snapshots and discard non-verbatim quotes."""
    fetch_results = list(getattr(ctx, "fetch_results", []) or [])
    successful = [r for r in fetch_results if getattr(r, "success", False) and getattr(r, "text", None)]

    if not successful:
        ctx.publish({"type": "stage.progress", "stage": "extract", "quote_verbatim_rate": 1.0, "kept": 0, "discarded": 0})
        return

    prompt = load_prompt("extract_evidence", 1)
    question = (
        ctx.research_questions[0]["question"]
        if getattr(ctx, "research_questions", None)
        else (ctx.brief.get("problem") or "Evaluate market demand, competitors, and pricing.")
    )

    total_candidates = 0
    kept_items: list[dict[str, Any]] = []
    discarded_count = 0

    for fetched in successful:
        url = str(fetched.url)
        doc_text = str(fetched.text)
        source_type = infer_source_type(url, SourceType.OTHER)
        publisher = urlparse(url).netloc
        user_msg = (
            prompt.user_template.replace("{question}", str(question))
            .replace("{source_type}", source_type.value)
            .replace("{publisher}", publisher)
            .replace("{published_at}", "unknown")
            .replace("{document}", doc_text[:12000])
        )
        batch = complete_structured(
            task=prompt.task,
            messages=[
                {"role": "system", "content": prompt.system},
                {"role": "user", "content": user_msg},
            ],
            schema=ExtractBatch,
            run_id=ctx.run_id,
        )

        for item in batch.items:
            total_candidates += 1
            if not is_verbatim_quote(item.quote, doc_text):
                discarded_count += 1
                continue
            ev_id = uuid5(_NAMESPACE, f"{ctx.run_id}:{url}:{item.quote}")
            kept_items.append(
                {
                    "id": str(ev_id),
                    "url": url,
                    "content_hash": getattr(fetched, "content_hash", "") or "",
                    "snapshot_uri": getattr(fetched, "snapshot_uri", None),
                    "accessed_at": getattr(fetched, "accessed_at", None) or datetime.now(UTC),
                    "source_type": source_type.value,
                    "publisher": publisher,
                    "title": getattr(fetched, "title", None),
                    "claim_text": item.claim_text,
                    "quote": item.quote,
                    "value": item.value,
                    "unit": item.unit,
                    "entity": item.entity,
                    "observed_at": item.observed_at,
                    "stance": item.stance,
                    "relevance": item.relevance,
                    "kind": item.kind,
                }
            )

    # Compute embeddings if embedder is configured
    embed_fn = getattr(ctx, "embed_fn", None)
    if kept_items and embed_fn is not None:
        vectors = embed_fn([item["claim_text"] for item in kept_items])
        for item, vec in zip(kept_items, vectors, strict=True):
            item["embedding"] = vec

    # Persist to PostgreSQL if running with a UUID run_id and DB is reachable
    if kept_items and _is_valid_uuid(ctx.run_id) and getattr(ctx, "persist_db", True):
        _persist_extracted(ctx, kept_items)

    ctx.extracted_evidence = kept_items
    verbatim_rate = (len(kept_items) / total_candidates) if total_candidates > 0 else 1.0

    ctx.publish(
        {
            "type": "stage.progress",
            "stage": "extract",
            "kept": len(kept_items),
            "discarded": discarded_count,
            "quote_verbatim_rate": round(verbatim_rate, 4),
        }
    )


def _persist_extracted(ctx: RunContext, items: list[dict[str, Any]]) -> None:
    import asyncio

    from fi_ai.db.repositories import PostgresRepository

    async def _write() -> None:
        repo = PostgresRepository()
        run_uuid = UUID(ctx.run_id)
        for item in items:
            src = await repo.upsert_source(
                url=item["url"],
                content_hash=item["content_hash"] or "unknown",
                source_type=item["source_type"],
                title=item["title"],
                publisher=item["publisher"],
                snapshot_uri=item["snapshot_uri"],
                accessed_at=item["accessed_at"],
            )
            item["source_id"] = str(src.id)
            await repo.insert_evidence(
                run_id=run_uuid,
                source_id=src.id,
                evidence_id=UUID(item["id"]),
                claim_text=item["claim_text"],
                quote=item["quote"],
                value=item["value"],
                unit=item["unit"],
                entity=item["entity"],
                observed_at=item["observed_at"],
                stance=item["stance"],
                relevance=item["relevance"],
                kind=item["kind"],
                embedding=item.get("embedding"),
            )

    try:
        asyncio.run(_write())
    except RuntimeError:
        # Already inside an event loop; caller handles async persistence
        pass
