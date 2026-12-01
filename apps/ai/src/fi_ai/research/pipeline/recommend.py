"""Stage: recommend — generate cited recommendations, assumptions, unknowns, and ADR-0007 score proposals."""

from __future__ import annotations

import json
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from fi_ai.evidence.quality_gate import check_recommendation
from fi_ai.llm.router import complete_structured
from fi_ai.research.orchestrator import RunContext, _is_valid_uuid

DIMENSION_KEYS = (
    "problem_severity",
    "market_attractiveness",
    "customer_willingness",
    "competitive_pressure",
    "differentiation",
    "timing",
    "monetization",
    "distribution_feasibility",
    "defensibility",
    "execution_fit",
)


class RecommendationItem(BaseModel):
    model_config = ConfigDict(extra="forbid")

    action: str = Field(min_length=3, max_length=200)
    rationale: str = Field(min_length=10, max_length=2000)
    cited_claim_ids: list[str] = Field(min_length=1)
    confidence: float = Field(ge=0.0, le=1.0, default=0.7)


class SeededAssumption(BaseModel):
    model_config = ConfigDict(extra="forbid")

    type: Literal[
        "customer",
        "problem",
        "behavior",
        "value",
        "wtp",
        "distribution",
        "differentiation",
        "retention",
        "execution",
    ]
    statement: str = Field(min_length=5, max_length=1000)
    importance: Literal["low", "medium", "high", "critical"] = "high"
    linked_claim_ids: list[str] = []


class ScoreProposal(BaseModel):
    model_config = ConfigDict(extra="forbid")

    dimension: Literal[
        "problem_severity",
        "market_attractiveness",
        "customer_willingness",
        "competitive_pressure",
        "differentiation",
        "timing",
        "monetization",
        "distribution_feasibility",
        "defensibility",
        "execution_fit",
    ]
    rating: float = Field(ge=1.0, le=10.0)
    rationale: str = Field(min_length=5, max_length=1000)
    cited_claim_ids: list[str] = Field(min_length=1)


class RecommendResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    recommendations: list[RecommendationItem] = Field(min_length=1)
    assumptions: list[SeededAssumption] = []
    unknowns: list[str] = Field(min_length=1)
    score_proposals: list[ScoreProposal] = Field(min_length=1)


def run(ctx: RunContext) -> None:
    """Produce quality-gated recommendations, assumptions, unknowns, and ADR-0007 score proposals."""
    claims = list(getattr(ctx, "claims", []) or [])
    insights = list(getattr(ctx, "insights", []) or [])

    if not claims:
        ctx.publish({"type": "stage.progress", "stage": "recommend", "recommendations": 0, "note": "no_claims"})
        return

    known_claim_ids = {str(c["id"]) for c in claims}
    payload = json.dumps(
        {
            "claims": [{"id": str(c["id"]), "module": c["module"], "statement": c["statement"], "status": c["status"]} for c in claims],
            "insights": insights,
            "dimensions": list(DIMENSION_KEYS),
        },
        ensure_ascii=False,
    )

    result = complete_structured(
        task="recommend",
        messages=[
            {
                "role": "system",
                "content": (
                    "Generate actionable recommendations, key assumptions to test, explicit unknowns/risks, "
                    "and score_proposals (1-10 rating + cited_claim_ids) for each opportunity dimension per ADR-0007. "
                    "Every recommendation and score proposal MUST cite existing claim IDs."
                ),
            },
            {"role": "user", "content": payload},
        ],
        schema=RecommendResult,
        run_id=ctx.run_id,
    )

    has_unknowns = bool([u for u in result.unknowns if u.strip()])
    for rec in result.recommendations:
        gate = check_recommendation(rec.cited_claim_ids, known_claim_ids, has_unknowns)
        if not gate.passed:
            raise ValueError(f"Recommendation failed quality gate: {'; '.join(gate.reasons)}")

    for prop in result.score_proposals:
        gate = check_recommendation(prop.cited_claim_ids, known_claim_ids, has_unknowns)
        if not gate.passed:
            raise ValueError(f"Score proposal for {prop.dimension} failed quality gate: {'; '.join(gate.reasons)}")

    ctx.recommendations = [r.model_dump(mode="json") for r in result.recommendations]
    ctx.assumptions = [a.model_dump(mode="json") for a in result.assumptions]
    ctx.score_proposals = [p.model_dump(mode="json") for p in result.score_proposals]

    if _is_valid_uuid(ctx.run_id) and getattr(ctx, "idea_id", None) and getattr(ctx, "persist_db", True):
        _persist_recommendations(ctx, result)

    ctx.publish(
        {
            "type": "stage.progress",
            "stage": "recommend",
            "recommendations": len(ctx.recommendations),
            "assumptions": len(ctx.assumptions),
            "score_proposals": len(ctx.score_proposals),
        }
    )


def _persist_recommendations(ctx: RunContext, result: RecommendResult) -> None:
    import asyncio

    from fi_ai.db.repositories import PostgresRepository

    async def _write() -> None:
        repo = PostgresRepository()
        idea_uuid = UUID(str(ctx.idea_id))
        run_uuid = UUID(ctx.run_id)

        assumption_ids: list[UUID] = []
        for assump in result.assumptions:
            rec = await repo.insert_assumption(
                idea_id=idea_uuid,
                type=assump.type,
                statement=assump.statement,
                importance=assump.importance,
                linked_claim_ids=[UUID(cid) for cid in assump.linked_claim_ids],
            )
            assumption_ids.append(rec.id)

        for r in result.recommendations:
            await repo.insert_recommendation(
                idea_id=idea_uuid,
                run_id=run_uuid,
                action=r.action,
                rationale=r.rationale,
                cited_claim_ids=[UUID(cid) for cid in r.cited_claim_ids],
                linked_assumption_ids=assumption_ids,
                confidence=r.confidence,
            )

        # ADR-0007: persist score_proposal insights for Node scorecard module
        for prop in result.score_proposals:
            summary = json.dumps(
                {
                    "dimension": prop.dimension,
                    "rating": prop.rating,
                    "rationale": prop.rationale,
                },
                ensure_ascii=False,
            )
            await repo.insert_insight(
                idea_id=idea_uuid,
                run_id=run_uuid,
                module="score_proposal",
                summary=summary,
                cited_claim_ids=[UUID(cid) for cid in prop.cited_claim_ids],
            )

    try:
        asyncio.run(_write())
    except RuntimeError:
        pass
