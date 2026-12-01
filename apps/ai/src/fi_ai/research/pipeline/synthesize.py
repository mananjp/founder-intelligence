"""Stage: synthesize — generate per-module insights that strictly cite existing claims."""

from __future__ import annotations

import json
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from fi_ai.llm.router import complete_structured
from fi_ai.research.orchestrator import RunContext, _is_valid_uuid

RESEARCH_MODULES = ("market", "customer", "competitive", "demand", "pricing", "gtm")


class ModuleInsight(BaseModel):
    model_config = ConfigDict(extra="forbid")

    module: Literal["market", "customer", "competitive", "demand", "pricing", "gtm"]
    summary: str = Field(min_length=10, max_length=2000)
    cited_claim_ids: list[str] = Field(min_length=1)


class SynthesizeResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    insights: list[ModuleInsight] = Field(min_length=1)


def _load_claims(ctx: RunContext) -> list[dict[str, Any]]:
    if getattr(ctx, "claims", None):
        return list(ctx.claims)
    if _is_valid_uuid(ctx.run_id) and getattr(ctx, "idea_id", None) and getattr(ctx, "persist_db", True):
        import asyncio

        from fi_ai.db.repositories import PostgresRepository

        async def _fetch() -> list[dict[str, Any]]:
            repo = PostgresRepository()
            rows = await repo.list_claims_for_idea(UUID(str(ctx.idea_id)))
            return [
                {"id": str(r.id), "module": r.module, "statement": r.statement, "status": r.status}
                for r in rows
            ]

        try:
            return asyncio.run(_fetch())
        except (OSError, RuntimeError):
            return []
    return []


def run(ctx: RunContext) -> None:
    """Synthesize per-module insights; reject any uncited or hallucinated claim_id."""
    claims = _load_claims(ctx)
    if not claims:
        ctx.publish({"type": "stage.progress", "stage": "synthesize", "insights": 0, "note": "no_claims"})
        return

    known_ids = {str(c["id"]) for c in claims}
    claims_payload = json.dumps(
        [{"id": str(c["id"]), "module": c["module"], "statement": c["statement"], "status": c["status"]} for c in claims],
        ensure_ascii=False,
    )

    result = complete_structured(
        task="synthesize_module",
        messages=[
            {
                "role": "system",
                "content": (
                    "Synthesize evidence-backed claims into concise per-module insights "
                    "(market, customer, competitive, demand, pricing, gtm). "
                    "Every insight MUST cite at least one valid claim id from the input list."
                ),
            },
            {"role": "user", "content": f"Claims:\n{claims_payload}"},
        ],
        schema=SynthesizeResult,
        run_id=ctx.run_id,
    )

    validated: list[dict[str, Any]] = []
    for ins in result.insights:
        if not ins.cited_claim_ids:
            raise ValueError(f"Uncited insight rejected for module {ins.module}")
        unknown = [cid for cid in ins.cited_claim_ids if cid not in known_ids]
        if unknown:
            raise ValueError(f"Insight cites unknown claim_ids: {unknown}")
        validated.append(ins.model_dump(mode="json"))

    if validated and _is_valid_uuid(ctx.run_id) and getattr(ctx, "idea_id", None) and getattr(ctx, "persist_db", True):
        _persist_insights(ctx, validated)

    ctx.insights = validated
    ctx.publish({"type": "stage.progress", "stage": "synthesize", "insights": len(validated)})


def _persist_insights(ctx: RunContext, insights: list[dict[str, Any]]) -> None:
    import asyncio

    from fi_ai.db.repositories import PostgresRepository

    async def _write() -> None:
        repo = PostgresRepository()
        idea_uuid = UUID(str(ctx.idea_id))
        run_uuid = UUID(ctx.run_id)
        for ins in insights:
            await repo.insert_insight(
                idea_id=idea_uuid,
                run_id=run_uuid,
                module=ins["module"],
                summary=ins["summary"],
                cited_claim_ids=[UUID(cid) for cid in ins["cited_claim_ids"]],
            )

    try:
        asyncio.run(_write())
    except RuntimeError:
        pass
