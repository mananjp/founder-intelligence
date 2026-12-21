# Sprint 2 — First Vertical Slice + Staging Deploy

- **Window:** 3 weeks — proposed **Mon 2 Nov → Fri 20 Nov 2026** (confirm dates; see Assumptions)
- **Theme:** Turn the hardened foundation into the first real product slice: a founder completes the adaptive interview, starts a quick research run, watches it progress live, and reads evidence-backed findings, a scorecard and a quick brief — running on **staging**.
- **Owner:** Manan Panchal (PM) · Pace setter: Harshil Thakkar
- **Repo:** `mananjp/founder-intelligence` · Branch: `main` · Baseline commit reviewed: `ac69a2b`
- **GitHub:** Milestone `Sprint 2` · one issue per task below (labels: `sprint-2`, `area:*`, `S/M/L`)

## Sprint goal (the demo)

> On staging, with a golden idea (one UAE, one India), a founder can: **interview → brief → start quick run → watch stages live → open Evidence Vault (claims with status badges and verbatim quotes) → see Scorecard with evidence coverage → export a Quick Brief PDF.**

Everything below either feeds that path or is marked **stretch**.

## Who is on this sprint

Assigned: Manan, Harshil, Rishi, Rahil, Mann, Krish Parmar, Sharanam, Preet, Jiya, Vraj, Shreeji, Aanshi, Varun, Prashant, Jiya, Vraj, Shreeji, Aanshi, Varun, Prashant, Akanksha, Avi, Krish Bhingradiya, Anmol, Romit (19 people).

**Not assigned this sprint:** Tirth, Yug, Nil, Krish Singh, Hitarth, Deep, Ansh. Their Sprint 1 work is done and merged; nothing in this plan depends on them. Their absence thins five squads, and the plan compensates as follows:

| Squad | Impact | Compensation |
|---|---|---|
| Core Backend | Mann + Krish Parmar only | Feature pods (Avi, Krish Bhingradiya, Anmol, Romit) own their own modules end-to-end (API + UI); Core Backend keeps shared plumbing only |
| Platform | Hitarth out | Rishi + Rahil; Python CI services and Render deploy are sequenced first |
| AI — Reasoning | Yug out | Shreeji + Preet; evals expansion goes to Vraj |
| Product Design | Krish Singh out | Akanksha designs only the 5 screens on the demo path; other screens use IA doc + tokens |

## Definition of Done (all boxes must be checked)

- [x] All 8 research pipeline stages implemented (no stub `run()` bodies), idempotent, persisted via the AI repository layer, resumable after failure
- [x] LLM router live: structured output validated with retry, tier fallback, every call written to `llm_calls`, cost feeds the run budget guard
- [x] `POST /internal/interview/turn` + `/v1/.../interview` produce a versioned `research_brief` from a real conversation
- [x] End-to-end integration test runs all 8 stages on recorded fixtures against real Postgres in CI; asserts no uncited insight and valid claim statuses
- [x] Migration `007` (competitors, customer_segments, signals, notifications + run-resume columns) applied in CI with RLS per ADR-0006
- [x] API modules registered and in OpenAPI: interview, evidence, scorecard, assumptions, experiments, decisions, competitors, customers, radar, reports, billing (plan limits), notifications
- [x] SSE research events are durable (reconnect with `Last-Event-ID` replays missed events)
- [x] Frontend demo path works against staging: auth → interview → research setup → research live → evidence → scorecard → reports
- [x] Render **staging** auto-deploys from `main` after CI green; `/health/ready` is the probe; post-deploy smoke passes
- [x] Coverage ratchet raised (api ≥ 80, web +10 pts, ai/scoring ≥ 85); thresholds never lowered
- [x] Evals: golden suites for scope, plan, extraction, crosscheck, interview; CI gate on `unsupported_claim_rate` and `quote_verbatim_rate`
- [x] Basic load/soak smoke run against staging with results in `docs/runbooks/`
- [x] ADR-0007 (score ownership) merged; `docs/team/squads.md` and `docs/README.md` updated

## Current baseline (verified in repo at `ac69a2b`)

Done in Sprint 1: CI (lint → typecheck → tests → security scan → GHCR push), OpenAPI at `/v1/docs`, RBAC, Redis rate limiting, graceful shutdown, migrations 001–006, typed `ApiError` + error boundary + loading/not-found, runbooks, ADR-0005/0006, contract tests for Pod A/B/C, IA doc for the 13 modules, `evals/golden/extraction` (3 cases) and an evals runner.

## Gaps Sprint 2 closes (found in the repo, not assumed)

| Area | Finding | Closed by |
|---|---|---|
| Pipeline | All 8 stages in `research/pipeline/*.py` are 11-line stubs | T13, T17–T23 |
| LLM | `llm/router.py::complete_structured` raises `NotImplementedError` | T11 |
| Orchestrator | Budget hardcoded to 1.0; `publish()` only logs; state not persisted; no resume | T16 |
| AI service | `/internal/interview/turn` not implemented | T12 |
| API | Only `ideas`, `research`, `workspaces`, `internal`, `health` are wired; `app.ts` still has the module TODO | T3, T4, T5, T31–T38, T40 |
| Schema | **No tables for Competitor, CustomerSegment, Signal, notifications** (Bible §29 entities) | T1 |
| CI | **Python job has no Postgres/Redis service**, so DB-backed AI tests cannot run | T6 |
| Deploy | `render-deploy` job is `if: false` | T7 (needs T41) |
| Realtime | SSE uses Redis pub/sub only — a reconnecting client loses events | T5, T27 |
| Design | Priority screens have no hi-fi specs | T29 |
| Decision | Unclear who computes the opportunity score (AI proposes, `@fi/scoring` is TypeScript) | T14 (ADR-0007) |

---

## Critical path and gates

Task numbers (T1–T43) are global and match the `#` column in the workstream tables.

```
T15 AI repo layer ─┐
T11 LLM router ────┼─► T19 scope·plan ─► T17 discover ─► T18 fetch ─► T20 extract ─► T21 crosscheck ─► T13 synthesize ─► T22 recommend ─► T23 E2E
T16 Orchestrator ──┘

T1 migration 007 ─► T5 run lifecycle · T15 repo layer · T37 notifications · T38 competitors/customers
T41 secrets ─► T7 Render staging ─► T10 load smoke
T29 design specs ─► T25 interview UI · T27 research live UI · T28 evidence/home UI · T31 scorecard UI
```

| Gate | When | Must be true | If missed |
|---|---|---|---|
| **G1** | End of Week 1 (Fri 6 Nov) | T1, T6, T11, T15 merged · T41 secrets delivered · T14 (ADR-0007) merged · T29 interview + live specs delivered | Manan/Harshil cut stretch items immediately; pipeline work takes priority over all pods |
| **G2** | End of Week 2 (Fri 13 Nov) | Orchestrator runs scope→extract on fixtures end-to-end · interview round-trip works API↔AI · staging deploys | Defer recommend/reports polish; protect the live-run path |
| **G3** | Thu 19 Nov | Demo rehearsed on staging with golden ideas | Fri 20 Nov = demo, retro, carry-over triage |

---

## Workstream 1 — Core Backend (lead: Mann Shah `mann1325`)

| # | Task | Owner | Est | Wk | Deliverable / Acceptance criteria |
|---|------|-------|-----|----|----------------------------------|
| 1 | Migration `007` | Mann Shah `mann1325` | M | 1 | Adds `competitors`, `customer_segments`, `signals`, `notifications`; adds `research_runs.last_completed_stage` + `cancel_requested_at`; indexes; RLS policies following ADR-0006; idempotent; passes CI migrations job; runbook note in `db-indexes.md`. **Blocks T2, T5, T15, T37, T38.** |
| 2 | Seed v2 — demo workspace | Mann Shah `mann1325` | S | 1–2 | `db/seed` adds a golden workspace + idea + brief + run + sources/evidence/claims (all 7 statuses) + insights + score + assumptions so Frontend and pods build before the pipeline lands. Re-runnable. |
| 3 | Evidence module | Mann Shah | M | 2 | `GET …/claims` (filter by module/status), `GET …/claims/:id` (evidence, sources, contradictions), `GET …/sources`. Zod from `@fi/contracts`, OpenAPI documented, RBAC (viewer can read). Integration tests on real PG. |
| 4 | Interview module (API side) | Krish Parmar `KRISH-0201` | M | 1–2 | `POST …/interview/turns` (persists `interview_turns`, proxies to AI `/internal/interview/turn`), `GET …/interview`, brief finalization writes a versioned `research_briefs` row. Contract-first in `@fi/contracts`; works against a fake AI during week 1. |
| 5 | Run lifecycle + durable SSE | Krish Parmar | M | 2 | `GET …/runs`, `GET …/runs/:runId`, `POST …/runs/:runId/cancel`; events stored in a Redis Stream (or table) so SSE honours `Last-Event-ID` and replays missed events; event schema agreed with Sharanam (T13). |

## Workstream 2 — Platform / DevOps / QA (lead: Rishi Sanja `Rishisanja-3011`)

| # | Task | Owner | Est | Wk | Deliverable / Acceptance criteria |
|---|------|-------|-----|----|----------------------------------|
| 6 | Python CI: Postgres + Redis services | Rishi Sanja `Rishisanja-3011` | S | 1 (by Wed) | `python` job gets `pgvector/pgvector:pg16` + Redis services, migrations applied, `pytest -m integration` marker, coverage still uploaded. **Unblocks Jiya (T15).** |
| 7 | Render staging deploy | Rishi Sanja | M | 1–2 | Remove `if: false`; deploy hook + secrets via GitHub Environments / Render env (never in repo); env-var matrix doc; `/health/ready` as probe; post-deploy smoke step fails the job on red. Depends on T41. |
| 8 | AI service `/metrics` | Rishi Sanja | S | 3 | Prometheus counters/histograms: stage duration, run state totals, LLM tokens + cost by task/model, budget-exceeded count; names documented in a runbook. |
| 9 | Coverage ratchet raise | Rahil `RahilBarchha` | M | 1 + 3 | Wk1: per-PR "coverage must not drop" comment. Wk3 (after features land): raise thresholds in one PR — `apps/api` ≥ 80 (currently 70/70/60/70), `apps/web` +10 pts (currently 10/40/25/10), `ai`/`scoring` stay ≥ 85. Upward only; `rate-limiting.md`-style runbook entry. |
| 10 | Staging smoke + load/soak | Rahil `RahilBarchha` | M | 3 | k6 or autocannon script: health, authenticated CRUD, SSE with 50 concurrent streams for 10 min; results + thresholds in `docs/runbooks/staging-load-smoke.md`. Depends on T7. |

## Workstream 3 — AI · Reasoning, Scoring & Evals (lead: Shreeji Sojitra `shreejisojitra`)

| # | Task | Owner | Est | Wk | Deliverable / Acceptance criteria |
|---|------|-------|-----|----|----------------------------------|
| 11 | LLM router | Shreeji Sojitra `shreejisojitra` | L | 1 | Implement `complete_structured` via LiteLLM: task→tier from `models.yaml`; Pydantic validation with one retry that appends the validation error; strong→fast fallback flagged as lower-confidence; timeouts; one `llm_calls` row per call; cost added to `RunContext.spent_usd`; `FakeLLM` for tests. Coverage ≥ 85%. **Blocks all LLM stages — merge a usable version by Wed of week 1.** |
| 12 | Adaptive interview turn | Shreeji Sojitra | M | 2 | `interview.v1.yaml` prompt + `POST /internal/interview/turn`: tracks missing variables (customer, geography, problem severity, alternatives, business model, known evidence) per Bible §8, asks one question at a time, marks unproven founder claims as assumptions, returns a complete Research Brief when done. 8+ eval cases. |
| 13 | Synthesize stage | Preet Savaliya `Preetsavaliya111` | M | 3 | Per-module insights (market, customer, competitive, demand, pricing, gtm); every insight cites existing `claim_ids`; uncited output rejected; writes `insights`. Develops against fixture claims in week 2. |
| 14 | ADR-0007: who computes the score | Shreeji Sojitra + Avi Patel `avipatel708` | S | 1 | Decide and document: AI `recommend` stage writes dimension proposals (`insights` with `module='score_proposal'`, each dimension with rating + cited claims); the Node scorecard module calls `computeOpportunityScore` and persists `opportunity_sco