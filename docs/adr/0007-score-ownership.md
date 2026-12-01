# ADR-0007: Opportunity Score Ownership & Computation Boundary

- Status: Accepted
- Deciders: AI Reasoning Squad, Pod A (Decision Layer), Core Architecture
- Date: 2026-11-06

## Context

Founder Intelligence computes a 10-dimension opportunity score (problem severity, market size, market growth, willingness to pay, competition intensity, differentiation potential, distribution feasibility, timing, unit economics, and execution/founder fit) alongside an overall weighted score and an evidence coverage percentage.

Because the AI service (`apps/ai`, Python) produces research insights and recommendations while the deterministic scoring package (`packages/scoring`, TypeScript) implements `computeOpportunityScore`, there was ambiguity over which runtime computes and persists `opportunity_scores`:

- If the AI service computes scores directly, scoring logic is duplicated across Python and TypeScript, drifting from `@fi/scoring` and ADR-0004 (deterministic scoring).
- If the Node API computes scores without structured AI proposals, it cannot map evidence-backed claims to each of the 10 dimensions.

## Decision

We split score computation cleanly across the two runtimes:

1. **AI `recommend` stage proposes dimension ratings**:
   - The AI pipeline's `recommend` stage evaluates the synthesized claims and outputs structured dimension proposals (dimension key, rating 1–10, rationale, and `cited_claim_ids`).
   - These proposals are persisted as `insights` rows with `module = 'score_proposal'` (and `cited_claim_ids` referencing real `claims` rows).
   - The AI service **never** writes `opportunity_scores` directly during normal pipeline execution.

2. **Node `scorecard` module computes and persists `opportunity_scores`**:
   - The Node API (`apps/api/src/modules/scorecard`) reads the latest `insights` where `module = 'score_proposal'` for the idea/run, together with the claim statuses of the cited claims.
   - It calls the deterministic `computeOpportunityScore` function in `@fi/scoring` to compute `overall_score`, `evidence_coverage`, and `dimension_scores` (including `model_version`).
   - `POST /v1/workspaces/:workspaceId/ideas/:ideaId/scorecard/compute` persists the resulting row in `opportunity_scores`.
   - `GET /v1/workspaces/:workspaceId/ideas/:ideaId/scorecard` returns the latest score and historical scores, always pairing the headline score with its evidence coverage (e.g., `7.8 / 10 · 62% evidence coverage`), never a bare score.

## Consequences

- Preserves ADR-0004: all score arithmetic, weighting, and evidence-coverage penalties live in one deterministic TypeScript package (`@fi/scoring`).
- Keeps every score traceable to `score_proposal` insights and their underlying `cited_claim_ids`.
- Allows scorecard recomputation if scoring weights or claim statuses change without re-running the LLM pipeline.
