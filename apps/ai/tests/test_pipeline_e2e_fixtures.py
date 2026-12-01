"""Tests for orchestrator persistence, search/discover, extract verbatim gate, synthesize, recommend, and 8-stage E2E."""

from __future__ import annotations

import json
from dataclasses import dataclass, field
from datetime import UTC, datetime
from types import SimpleNamespace
from unittest.mock import patch
from uuid import uuid4

import pytest

from fi_ai.evidence.schemas import ClaimStatus, SourceType
from fi_ai.llm.router import reset_completion_backend, set_completion_backend
from fi_ai.research.orchestrator import Orchestrator, RunContext
from fi_ai.research.pipeline import discover, extract, recommend, synthesize
from fi_ai.research.search import (
    FixtureSearchProvider,
    SearchResult,
    build_geo_queries,
    canonicalize_url,
    rank_and_dedupe,
)
from fi_ai.research.state import RunState


@pytest.fixture(autouse=True)
def _set_llm_env(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("LLM_FAST_MODEL", "fake-fast-model")
    monkeypatch.setenv("LLM_STRONG_MODEL", "fake-strong-model")
    monkeypatch.setenv("LLM_EMBED_MODEL", "fake-embed-model")
    monkeypatch.setattr("fi_ai.llm.router._emit_tracking", lambda *args, **kwargs: None)
    monkeypatch.setattr("fi_ai.research.orchestrator.RunContext._get_redis", lambda self: self._redis)


def _fake_llm_response(payload: dict) -> SimpleNamespace:
    return SimpleNamespace(
        choices=[SimpleNamespace(message=SimpleNamespace(content=json.dumps(payload)))],
        usage=SimpleNamespace(prompt_tokens=10, completion_tokens=20),
    )


class _FakeRedis:
    def __init__(self) -> None:
        self.streams: list[tuple[str, dict, int, bool]] = []
        self.published: list[tuple[str, str]] = []

    def xadd(self, key: str, fields: dict, maxlen: int = 1000, approximate: bool = True) -> str:
        self.streams.append((key, fields, maxlen, approximate))
        return "1-0"

    def publish(self, channel: str, payload: str) -> int:
        self.published.append((channel, payload))
        return 1


@dataclass
class _FakeFetchResult:
    url: str
    success: bool
    text: str | None = None
    content_hash: str = "abc123"
    title: str | None = "Test Source"
    snapshot_uri: str | None = "mem://snap"
    accessed_at: datetime = field(default_factory=lambda: datetime.now(UTC))


def test_orchestrator_publishes_to_redis_stream_and_pubsub():
    fake_redis = _FakeRedis()
    ctx = RunContext("run-stream-1", redis_client=fake_redis)
    ctx.publish({"type": "stage.started", "stage": "scoping"})

    assert len(fake_redis.streams) == 1
    assert fake_redis.streams[0][0] == "run:run-stream-1:events"
    assert len(fake_redis.published) == 1
    assert fake_redis.published[0][0] == "run:run-stream-1"


def test_orchestrator_resumes_from_last_completed_stage_and_honors_cancel():
    orch = Orchestrator("run-resume-1", persist=False)
    executed: list[str] = []

    def _make_stage(name: str):
        def _fn(ctx: RunContext) -> None:
            executed.append(name)

        return _fn

    stages = {
        RunState.SCOPING: _make_stage("scoping"),
        RunState.PLANNING: _make_stage("planning"),
        RunState.DISCOVERING: _make_stage("discovering"),
        RunState.FETCHING: _make_stage("fetching"),
        RunState.EXTRACTING: _make_stage("extracting"),
        RunState.CROSSCHECKING: _make_stage("crosschecking"),
        RunState.SYNTHESIZING: _make_stage("synthesizing"),
        RunState.RECOMMENDING: _make_stage("recommending"),
    }

    with (
        patch("fi_ai.research.orchestrator._registry", return_value=stages),
        patch.object(orch, "_load_run_state", return_value=RunState.FETCHING),
    ):
        state = orch.execute()

    assert state == RunState.COMPLETED
    assert executed == ["extracting", "crosschecking", "synthesizing", "recommending"]

    # Cancel check
    orch2 = Orchestrator("run-cancel-1", persist=False)
    orch2.ctx.cancel_requested = True
    assert orch2.execute() == RunState.CANCELLED


def test_search_geo_templates_dedupe_and_prior_ranking():
    uae_queries = build_geo_queries("B2B invoice software", ["UAE"])
    india_queries = build_geo_queries("B2B invoice software", ["India"])
    assert any("UAE" in q for q in uae_queries)
    assert any("India" in q for q in india_queries)

    assert canonicalize_url("https://Example.COM/path/?utm_source=x&a=1#frag") == "https://example.com/path?a=1"

    ranked = rank_and_dedupe(
        [
            SearchResult(url="https://reddit.com/r/startups/1", source_type=SourceType.COMMUNITY, score=0.9),
            SearchResult(url="https://u.ae/en/business/", source_type=SourceType.GOVERNMENT, score=0.7),
            SearchResult(url="https://u.ae/en/business/?utm_medium=cpc", source_type=SourceType.GOVERNMENT, score=0.6),
        ]
    )
    assert len(ranked) == 2
    assert ranked[0].source_type == SourceType.GOVERNMENT


def test_discover_stage_with_fixture_provider_respects_query_cap():
    ctx = RunContext("run-disc-1")
    ctx.geography = ["UAE", "India"]
    ctx.planned_tasks = [
        {"task_type": "search", "query": f"query {i}", "source_class": "news"} for i in range(10)
    ]
    ctx.max_search_queries = 4
    ctx.search_provider = FixtureSearchProvider(
        [
            SearchResult(url="https://gulfnews.com/uae-sme", source_type=SourceType.NEWS, score=0.8),
            SearchResult(url="https://economictimes.indiatimes.com/sme", source_type=SourceType.NEWS, score=0.75),
        ]
    )
    events = []
    ctx.publish = events.append
    discover.run(ctx)

    assert len(ctx.discovered_urls) == 2
    assert events[-1]["queries_executed"] == 4


def test_extract_verbatim_gate_discards_non_verbatim_quotes():
    ctx = RunContext("run-ext-1")
    ctx.persist_db = False
    ctx.fetch_results = [
        _FakeFetchResult(
            url="https://example.com/report",
            success=True,
            text="UAE SMEs   spend an average of 14 hours per week on manual VAT reconciliation.",
        )
    ]

    def fake_llm(model, messages, **kwargs):
        return _fake_llm_response(
            {
                "items": [
                    {
                        "claim_text": "UAE SMEs spend 14 hours/week on VAT reconciliation",
                        "quote": "UAE SMEs spend an average of 14 hours per week on manual VAT reconciliation.",
                        "stance": "supports",
                        "relevance": 0.9,
                        "kind": "fact",
                    },
                    {
                        "claim_text": "Hallucinated stat",
                        "quote": "99% of SMEs went bankrupt in 2025",
                        "stance": "supports",
                        "relevance": 0.8,
                        "kind": "fact",
                    },
                ]
            }
        )

    set_completion_backend(fake_llm)
    events = []
    ctx.publish = events.append
    try:
        extract.run(ctx)
    finally:
        reset_completion_backend()

    assert len(ctx.extracted_evidence) == 1
    assert events[-1]["kept"] == 1
    assert events[-1]["discarded"] == 1
    assert events[-1]["quote_verbatim_rate"] == 0.5


def test_synthesize_and_recommend_quality_gates():
    claim_id = str(uuid4())
    ctx = RunContext("run-syn-1")
    ctx.persist_db = False
    ctx.claims = [{"id": claim_id, "module": "market", "statement": "Strong SME demand in UAE", "status": "supported"}]

    # Uncited / unknown claim_id must fail
    set_completion_backend(
        lambda model, messages, **kwargs: _fake_llm_response(
            {"insights": [{"module": "market", "summary": "Market is growing rapidly.", "cited_claim_ids": [str(uuid4())]}]}
        )
    )
    try:
        with pytest.raises(ValueError, match="unknown claim_ids"):
            synthesize.run(ctx)
    finally:
        reset_completion_backend()

    # Valid synthesize + recommend
    def valid_llm(model, messages, **kwargs):
        sys_msg = messages[0]["content"]
        if "Synthesize" in sys_msg:
            return _fake_llm_response(
                {"insights": [{"module": "market", "summary": "UAE SME demand is validated.", "cited_claim_ids": [claim_id]}]}
            )
        return _fake_llm_response(
            {
                "recommendations": [
                    {"action": "Proceed to concierge MVP", "rationale": "Strong UAE SME pain point.", "cited_claim_ids": [claim_id], "confidence": 0.8}
                ],
                "assumptions": [
                    {"type": "wtp", "statement": "SMEs will pay $99/mo", "importance": "high", "linked_claim_ids": [claim_id]}
                ],
                "unknowns": ["Exact enterprise sales cycle length in Dubai"],
                "score_proposals": [
                    {"dimension": "problem_severity", "rating": 8.0, "rationale": "High manual overhead", "cited_claim_ids": [claim_id]}
                ],
            }
        )

    set_completion_backend(valid_llm)
    try:
        synthesize.run(ctx)
        recommend.run(ctx)
    finally:
        reset_completion_backend()

    assert len(ctx.insights) == 1
    assert len(ctx.recommendations) == 1
    assert len(ctx.score_proposals) == 1


@pytest.mark.parametrize("geography", [["UAE"], ["India"]])
def test_e2e_8_stage_pipeline_on_fixtures(geography: list[str]):
    """Run all 8 stages end-to-end on recorded fixtures for UAE and India golden ideas."""
    claim_id = str(uuid4())
    orch = Orchestrator(f"e2e-{geography[0].lower()}", persist=False)
    orch.ctx.geography = geography
    orch.ctx.brief = {
        "problem": f"Automated GST/VAT compliance for SMEs in {geography[0]}",
        "customer": "Finance teams at 10-100 person SMEs",
        "geography": geography,
    }
    orch.ctx.search_provider = FixtureSearchProvider(
        [
            SearchResult(
                url=f"https://example.com/{geography[0].lower()}-tax",
                source_type=SourceType.GOVERNMENT,
                score=0.9,
            )
        ]
    )

    class _FakeFetchClient:
        def fetch_all(self, urls):
            return [
                _FakeFetchResult(
                    url=u,
                    success=True,
                    text=f"Official {geography[0]} SME tax filing deadline requires monthly digital reconciliation.",
                )
                for u in urls
            ]

    orch.ctx.fetch_client = _FakeFetchClient()

    def _stage_scope(ctx: RunContext) -> None:
        ctx.research_questions = [
            {"question_id": "rq_0123456789abcdef", "question": f"What is SME tax burden in {geography[0]}?"}
        ]

    def _stage_plan(ctx: RunContext) -> None:
        ctx.planned_tasks = [
            {"task_type": "search", "query": "SME tax reconciliation", "source_class": "government"}
        ]

    def _stage_crosscheck(ctx: RunContext) -> None:
        assert len(ctx.extracted_evidence) >= 1
        ctx.claims = [
            {
                "id": claim_id,
                "module": "market",
                "statement": f"{geography[0]} SMEs require monthly digital reconciliation",
                "status": ClaimStatus.SUPPORTED.value,
            }
        ]

    def fake_llm(model, messages, **kwargs):
        sys_msg = messages[0]["content"]
        if "extract verifiable evidence" in sys_msg.lower():
            return _fake_llm_response(
                {
                    "items": [
                        {
                            "claim_text": f"{geography[0]} SMEs require monthly digital reconciliation",
                            "quote": f"Official {geography[0]} SME tax filing deadline requires monthly digital reconciliation.",
                            "stance": "supports",
                            "relevance": 0.9,
                            "kind": "fact",
                        }
                    ]
                }
            )
        if "synthesize" in sys_msg.lower():
            return _fake_llm_response(
                {
                    "insights": [
                        {
                            "module": "market",
                            "summary": f"Mandatory monthly reconciliation creates recurring demand in {geography[0]}.",
                            "cited_claim_ids": [claim_id],
                        }
                    ]
                }
            )
        return _fake_llm_response(
            {
                "recommendations": [
                    {
                        "action": "Build automated reconciliation wedge",
                        "rationale": "Regulatory mandate drives urgency.",
                        "cited_claim_ids": [claim_id],
                        "confidence": 0.85,
                    }
                ],
                "assumptions": [
                    {
                        "type": "wtp",
                        "statement": "SMEs will pay for automated filing",
                        "importance": "high",
                        "linked_claim_ids": [claim_id],
                    }
                ],
                "unknowns": ["Distribution partner conversion rate"],
                "score_proposals": [
                    {
                        "dimension": "problem_severity",
                        "rating": 8.5,
                        "rationale": "Mandatory compliance",
                        "cited_claim_ids": [claim_id],
                    }
                ],
            }
        )

    stages = {
        RunState.SCOPING: _stage_scope,
        RunState.PLANNING: _stage_plan,
        RunState.DISCOVERING: discover.run,
        RunState.FETCHING: lambda c: setattr(c, "fetch_results", c.fetch_client.fetch_all(c.discovered_urls)),
        RunState.EXTRACTING: extract.run,
        RunState.CROSSCHECKING: _stage_crosscheck,
        RunState.SYNTHESIZING: synthesize.run,
        RunState.RECOMMENDING: recommend.run,
    }

    set_completion_backend(fake_llm)
    try:
        with patch("fi_ai.research.orchestrator._registry", return_value=stages):
            final_state = orch.execute()
    finally:
        reset_completion_backend()

    assert final_state == RunState.COMPLETED
    assert len(orch.ctx.insights) == 1
    assert all(ins["cited_claim_ids"] for ins in orch.ctx.insights)
    assert ClaimStatus(orch.ctx.claims[0]["status"]) in set(ClaimStatus)
    assert not orch.ctx.over_budget()
