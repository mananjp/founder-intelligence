"""Research orchestrator: runs stages in order, checkpoints after each, enforces budget, emits progress events.

Every stage must be idempotent: re-running a stage for the same run_id must not duplicate rows
(use natural keys such as (run_id, url_hash) and UPSERT).
"""

from __future__ import annotations

import json
from collections.abc import Callable
from datetime import UTC, datetime
from typing import Any, Protocol
from uuid import UUID

import psycopg
import structlog
from psycopg.rows import dict_row
from redis.exceptions import RedisError

from fi_ai.config import settings
from fi_ai.metrics import observe_stage_duration, record_budget_exceeded, record_run_state
from fi_ai.research.state import TERMINAL, RunState, next_state

log = structlog.get_logger()

STAGE_ORDER: tuple[RunState, ...] = (
    RunState.SCOPING,
    RunState.PLANNING,
    RunState.DISCOVERING,
    RunState.FETCHING,
    RunState.EXTRACTING,
    RunState.CROSSCHECKING,
    RunState.SYNTHESIZING,
    RunState.RECOMMENDING,
)


def _database_dsn() -> str:
    url = settings.database_url
    for prefix in ("postgresql+psycopg://", "postgresql+psycopg2://", "postgres://"):
        if url.startswith(prefix):
            return "postgresql://" + url.removeprefix(prefix)
    return url


def _budget_for_depth(depth: str | None) -> float:
    mapping = {
        "quick": float(settings.run_budget_usd_quick),
        "standard": float(settings.run_budget_usd_standard),
        "deep": float(settings.run_budget_usd_deep),
    }
    return mapping.get((depth or "quick").lower(), float(settings.run_budget_usd_quick))


class RunContext:
    """Loaded per run: brief, geography, depth, budget tracker, db session, event publisher."""

    def __init__(
        self,
        run_id: str,
        *,
        redis_client: Any = None,
        db_dsn: str | None = None,
    ) -> None:
        self.run_id = run_id
        self.idea_id: str | None = None
        self.workspace_id: str | None = None
        self.brief_id: str | None = None
        self.depth: str = "quick"
        self.geography: list[str] = []
        self.brief: dict[str, Any] = {}
        self.spent_usd: float = 0.0
        self.budget_usd: float = _budget_for_depth("quick")
        self.last_completed_stage: str | None = None
        self.cancel_requested: bool = False
        self._redis = redis_client
        self._db_dsn = db_dsn

        # In-memory stage handoff buffers (also persisted to DB when DB is available)
        self.research_questions: list[dict[str, Any]] = []
        self.planned_tasks: list[dict[str, Any]] = []
        self.discovered_results: list[Any] = []
        self.discovered_urls: list[str] = []
        self.fetch_results: list[Any] = []
        self.extracted_evidence: list[dict[str, Any]] = []
        self.claims: list[dict[str, Any]] = []
        self.insights: list[dict[str, Any]] = []
        self.recommendations: list[dict[str, Any]] = []
        self.score_proposals: list[dict[str, Any]] = []
        self.assumptions: list[dict[str, Any]] = []

    def _get_redis(self) -> Any:
        if self._redis is not None:
            return self._redis
        try:
            import redis

            self._redis = redis.Redis.from_url(settings.redis_url, decode_responses=True, socket_connect_timeout=1.0)
        except (RedisError, ImportError, ValueError, OSError):
            self._redis = None
        return self._redis

    def publish(self, event: dict) -> None:
        """Publish event to Redis durable stream ``run:{runId}:events`` and pub/sub ``run:{runId}``."""
        log.info("run.event", run_id=self.run_id, **event)
        client = self._get_redis()
        if client is None:
            return
        enriched = {
            **event,
            "runId": self.run_id,
            "timestamp": event.get("timestamp") or datetime.now(UTC).isoformat(),
        }
        payload = json.dumps(enriched, default=str)
        stream_key = f"run:{self.run_id}:events"
        channel_key = f"run:{self.run_id}"
        try:
            client.xadd(
                stream_key,
                {"type": str(event.get("type", "event")), "data": payload},
                maxlen=1000,
                approximate=True,
            )
            client.publish(channel_key, payload)
        except (RedisError, OSError, RuntimeError, ValueError) as exc:
            log.warning("run.event.redis_publish_failed", run_id=self.run_id, error=str(exc))

    def over_budget(self) -> bool:
        return self.spent_usd >= self.budget_usd


class Stage(Protocol):
    def __call__(self, ctx: RunContext) -> None: ...


def _registry() -> dict[RunState, Callable[[RunContext], None]]:
    from fi_ai.research.pipeline import (
        crosscheck,
        discover,
        extract,
        fetch,
        plan,
        recommend,
        scope,
        synthesize,
    )

    return {
        RunState.SCOPING: scope.run,
        RunState.PLANNING: plan.run,
        RunState.DISCOVERING: discover.run,
        RunState.FETCHING: fetch.run,
        RunState.EXTRACTING: extract.run,
        RunState.CROSSCHECKING: crosscheck.run,
        RunState.SYNTHESIZING: synthesize.run,
        RunState.RECOMMENDING: recommend.run,
    }


def _is_valid_uuid(value: str) -> bool:
    try:
        UUID(value)
        return True
    except ValueError:
        return False


class Orchestrator:
    def __init__(
        self,
        run_id: str,
        *,
        redis_client: Any = None,
        db_dsn: str | None = None,
        persist: bool = True,
    ) -> None:
        self.ctx = RunContext(run_id, redis_client=redis_client, db_dsn=db_dsn)
        self._persist = persist and _is_valid_uuid(run_id)

    def _dsn(self) -> str:
        return self.ctx._db_dsn or _database_dsn()

    def _load_run_state(self) -> RunState:
        """Load persisted run state, brief, budget, and resume checkpoint from PostgreSQL."""
        if not self._persist:
            return RunState.CREATED
        try:
            with (
                psycopg.connect(self._dsn(), row_factory=dict_row, connect_timeout=2) as conn,
                conn.cursor() as cur,
            ):
                cur.execute(
                    """
                    SELECT
                        rr.id, rr.workspace_id, rr.idea_id, rr.brief_id,
                        rr.depth, rr.geography, rr.state, rr.budget_usd,
                        rr.spent_usd, rr.last_completed_stage, rr.cancel_requested_at,
                        rb.problem, rb.customer, rb.geography AS brief_geography,
                        rb.category, rb.alternatives, rb.business_model,
                        rb.differentiation, rb.known_evidence, rb.unknowns,
                        rb.research_questions
                    FROM research_runs rr
                    JOIN research_briefs rb ON rb.id = rr.brief_id
                    WHERE rr.id = %s
                    """,
                    (UUID(self.ctx.run_id),),
                )
                row = cur.fetchone()
                if row is None:
                    return RunState.CREATED

                self.ctx.workspace_id = str(row["workspace_id"])
                self.ctx.idea_id = str(row["idea_id"])
                self.ctx.brief_id = str(row["brief_id"])
                self.ctx.depth = str(row["depth"] or "quick")
                self.ctx.geography = list(row["geography"] or row["brief_geography"] or [])
                self.ctx.budget_usd = (
                    float(row["budget_usd"])
                    if row["budget_usd"] is not None
                    else _budget_for_depth(self.ctx.depth)
                )
                self.ctx.spent_usd = float(row["spent_usd"] or 0.0)
                self.ctx.last_completed_stage = row["last_completed_stage"]
                self.ctx.cancel_requested = row["cancel_requested_at"] is not None
                self.ctx.brief = {
                    "problem": row["problem"],
                    "customer": row["customer"],
                    "geography": list(row["brief_geography"] or []),
                    "category": row["category"],
                    "alternatives": row["alternatives"],
                    "business_model": row["business_model"],
                    "differentiation": row["differentiation"],
                    "known_evidence": list(row["known_evidence"] or []),
                    "unknowns": list(row["unknowns"] or []),
                }
                if row["research_questions"]:
                    self.ctx.research_questions = list(row["research_questions"])

                if self.ctx.last_completed_stage:
                    try:
                        return RunState(self.ctx.last_completed_stage)
                    except ValueError:
                        pass
                raw_state = row["state"]
                if raw_state in {RunState.FAILED.value, RunState.PARTIAL.value}:
                    return RunState.CREATED
                try:
                    return RunState(raw_state)
                except ValueError:
                    return RunState.CREATED
        except (psycopg.Error, OSError, ValueError) as exc:
            log.warning("orchestrator.load_run_skipped", run_id=self.ctx.run_id, error=str(exc))
            return RunState.CREATED

    def _is_cancel_requested(self) -> bool:
        if self.ctx.cancel_requested:
            return True
        if not self._persist:
            return False
        try:
            with (
                psycopg.connect(self._dsn(), row_factory=dict_row, connect_timeout=2) as conn,
                conn.cursor() as cur,
            ):
                cur.execute(
                    "SELECT cancel_requested_at FROM research_runs WHERE id = %s",
                    (UUID(self.ctx.run_id),),
                )
                row = cur.fetchone()
                if row and row["cancel_requested_at"] is not None:
                    self.ctx.cancel_requested = True
                    return True
        except (psycopg.Error, OSError, ValueError) as exc:
            log.debug("orchestrator.cancel_check_skipped", run_id=self.ctx.run_id, error=str(exc))
        return False

    def _persist_checkpoint(
        self,
        *,
        state: RunState,
        last_completed_stage: str | None = None,
        completed: bool = False,
    ) -> None:
        if not self._persist:
            return
        try:
            with (
                psycopg.connect(self._dsn(), connect_timeout=2) as conn,
                conn.cursor() as cur,
            ):
                cur.execute(
                    """
                    UPDATE research_runs
                    SET
                        state = %s,
                        spent_usd = %s,
                        budget_usd = COALESCE(budget_usd, %s),
                        last_completed_stage = COALESCE(%s, last_completed_stage),
                        completed_at = CASE WHEN %s THEN COALESCE(completed_at, NOW()) ELSE completed_at END
                    WHERE id = %s
                    """,
                    (
                        state.value,
                        round(self.ctx.spent_usd, 2),
                        round(self.ctx.budget_usd, 2),
                        last_completed_stage,
                        completed,
                        UUID(self.ctx.run_id),
                    ),
                )
                conn.commit()
        except (psycopg.Error, OSError, ValueError) as exc:
            log.warning("orchestrator.persist_checkpoint_failed", run_id=self.ctx.run_id, error=str(exc))

    def execute(self) -> RunState:
        from time import perf_counter

        stages = _registry()
        state = self._load_run_state()

        if state in TERMINAL:
            return state

        while state not in TERMINAL:
            if self._is_cancel_requested():
                state = RunState.CANCELLED
                self._persist_checkpoint(state=state, completed=True)
                break

            state = next_state(state)
            if state in TERMINAL:
                break

            if self.ctx.over_budget():
                record_budget_exceeded()
                state = RunState.PARTIAL
                self._persist_checkpoint(state=state, completed=True)
                break

            self._persist_checkpoint(state=state)
            self.ctx.publish({"type": "stage.started", "stage": state.value})
            stage = state
            started_at = perf_counter()
            try:
                stages[stage](self.ctx)
            except Exception as exc:
                log.exception("stage.failed", stage=stage.value)
                self.ctx.publish({"type": "stage.failed", "stage": stage.value, "error": str(exc)})
                state = RunState.FAILED
                self._persist_checkpoint(state=state, completed=True)
                break
            finally:
                observe_stage_duration(stage.value, perf_counter() - started_at)

            self.ctx.last_completed_stage = stage.value
            self._persist_checkpoint(state=state, last_completed_stage=stage.value)
            self.ctx.publish({"type": "stage.completed", "stage": state.value})

        if state == RunState.COMPLETED:
            self._persist_checkpoint(state=state, completed=True)

        record_run_state(state.value)
        self.ctx.publish({"type": "run.finished", "state": state.value})
        return state
