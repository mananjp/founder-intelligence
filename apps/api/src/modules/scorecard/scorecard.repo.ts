import type { ClaimStatus, DimensionKey, OpportunityScore } from "@fi/contracts";
import { computeOpportunityScore, type DimensionInput } from "@fi/scoring";
import { withWorkspace } from "../../lib/db.js";
import { toIsoString } from "../../lib/claims.js";
import { HttpError } from "../../middleware/errorHandler.js";
import { ScoreProposalSummary } from "./scorecard.schema.js";

export interface PersistedOpportunityScore extends OpportunityScore {
  id: string;
  runId: string | null;
  createdAt: string;
  headline: string;
}

export interface ScorecardResponse {
  latest: PersistedOpportunityScore | null;
  history: PersistedOpportunityScore[];
}

export interface IdeaOverview {
  ideaId: string;
  latestRun: {
    id: string;
    state: string;
    depth: string;
    createdAt: string;
    completedAt: string | null;
  } | null;
  scorecard: {
    overallScore: number;
    evidenceCoverage: number;
    scoringModelVersion: string;
    headline: string;
    createdAt: string;
  } | null;
  claimCounts: Record<ClaimStatus | "total", number>;
  openAssumptionsCount: number;
  topRisks: string[];
}

type ScoreRow = {
  id: string;
  idea_id: string;
  run_id: string | null;
  dimension_scores: Record<
    string,
    { score: number; evidenceCoverage?: number; evidence_coverage?: number; citedClaimIds?: string[]; citations?: string[] }
  >;
  overall_score: string | number;
  evidence_coverage: string | number;
  scoring_model_version: string;
  created_at: Date | string;
};

function formatHeadline(score: number, coverage: number): string {
  return `${score.toFixed(1)} / 10 · ${Math.round(coverage * 100)}% evidence coverage`;
}

function mapScoreRow(row: ScoreRow): PersistedOpportunityScore {
  const overallScore = Number(row.overall_score);
  const evidenceCoverage = Number(row.evidence_coverage);
  const dimensions: OpportunityScore["dimensions"] = {};

  for (const [key, val] of Object.entries(row.dimension_scores ?? {})) {
    dimensions[key as DimensionKey] = {
      score: Number(val.score ?? 0),
      evidenceCoverage: Number(val.evidenceCoverage ?? val.evidence_coverage ?? 0),
      citedClaimIds: val.citedClaimIds ?? val.citations ?? [],
    };
  }

  return {
    id: row.id,
    ideaId: row.idea_id,
    runId: row.run_id,
    overallScore,
    evidenceCoverage,
    dimensions,
    scoringModelVersion: row.scoring_model_version,
    createdAt: toIsoString(row.created_at),
    headline: formatHeadline(overallScore, evidenceCoverage),
  };
}

function statusCoverageWeight(status: string): number {
  if (status === "verified" || status === "supported") return 1;
  if (status === "directional") return 0.6;
  if (status === "conflicting") return 0.4;
  return 0.1;
}

export const scorecardRepo = {
  getScorecard(workspaceId: string, ideaId: string): Promise<ScorecardResponse> {
    return withWorkspace(workspaceId, async (c) => {
      const { rows: ideaRows } = await c.query(
        "SELECT id FROM ideas WHERE workspace_id = $1 AND id = $2",
        [workspaceId, ideaId],
      );
      if (!ideaRows[0]) {
        throw new HttpError(404, "idea_not_found", "Idea not found");
      }

      const { rows } = await c.query<ScoreRow>(
        `SELECT id, idea_id, run_id, dimension_scores, overall_score,
                evidence_coverage, scoring_model_version, created_at
         FROM opportunity_scores
         WHERE idea_id = $1
         ORDER BY created_at DESC`,
        [ideaId],
      );

      const history = rows.map(mapScoreRow);
      return {
        latest: history[0] ?? null,
        history,
      };
    });
  },

  computeAndPersist(
    workspaceId: string,
    ideaId: string,
    runId?: string,
  ): Promise<PersistedOpportunityScore> {
    return withWorkspace(workspaceId, async (c) => {
      const { rows: ideaRows } = await c.query(
        "SELECT id FROM ideas WHERE workspace_id = $1 AND id = $2",
        [workspaceId, ideaId],
      );
      if (!ideaRows[0]) {
        throw new HttpError(404, "idea_not_found", "Idea not found");
      }

      let targetRunId = runId ?? null;
      if (!targetRunId) {
        const { rows: runRows } = await c.query<{ id: string }>(
          `SELECT id FROM research_runs
           WHERE workspace_id = $1 AND idea_id = $2
           ORDER BY created_at DESC LIMIT 1`,
          [workspaceId, ideaId],
        );
        targetRunId = runRows[0]?.id ?? null;
      }

      const { rows: proposalRows } = await c.query<{
        id: string;
        run_id: string | null;
        summary: string;
        cited_claim_ids: string[] | null;
      }>(
        `SELECT id, run_id, summary, cited_claim_ids
         FROM insights
         WHERE idea_id = $1 AND module = 'score_proposal'
           AND ($2::uuid IS NULL OR run_id = $2::uuid)
         ORDER BY created_at DESC`,
        [ideaId, targetRunId],
      );

      if (!proposalRows.length) {
        throw new HttpError(
          409,
          "no_score_proposals",
          "No score_proposal insights exist for this idea yet",
        );
      }

      // Deduplicate by dimension (latest proposal wins)
      const parsedByDimension = new Map<
        DimensionKey,
        { rating: number; citedClaimIds: string[] }
      >();

      const allClaimIds = new Set<string>();
      for (const row of proposalRows) {
        let rawJson: unknown;
        try {
          rawJson = JSON.parse(row.summary);
        } catch {
          continue;
        }
        const parsed = ScoreProposalSummary.safeParse(rawJson);
        if (!parsed.success) continue;
        if (parsedByDimension.has(parsed.data.dimension)) continue;
        const claimIds = row.cited_claim_ids ?? [];
        parsedByDimension.set(parsed.data.dimension, {
          rating: parsed.data.rating,
          citedClaimIds: claimIds,
        });
        for (const cid of claimIds) allClaimIds.add(cid);
      }

      if (parsedByDimension.size === 0) {
        throw new HttpError(
          422,
          "invalid_score_proposals",
          "Score proposal insights could not be parsed into valid dimensions",
        );
      }

      const claimStatusMap = new Map<string, string>();
      if (allClaimIds.size > 0) {
        const { rows: claimRows } = await c.query<{ id: string; status: string }>(
          "SELECT id, status FROM claims WHERE idea_id = $1 AND id = ANY($2::uuid[])",
          [ideaId, Array.from(allClaimIds)],
        );
        for (const cr of claimRows) {
          claimStatusMap.set(cr.id, cr.status);
        }
      }

      const dimensionInputs: DimensionInput[] = [];
      const dimensionScoresJson: Record<string, unknown> = {};

      for (const [key, item] of parsedByDimension.entries()) {
        const coverage =
          item.citedClaimIds.length > 0
            ? Math.round(
                (item.citedClaimIds.reduce(
                  (acc, cid) =>
                    acc + statusCoverageWeight(claimStatusMap.get(cid) ?? "unverified"),
                  0,
                ) /
                  item.citedClaimIds.length) *
                  1000,
              ) / 1000
            : 0;

        dimensionInputs.push({
          key,
          score: item.rating,
          evidenceCoverage: coverage,
          citedClaimIds: item.citedClaimIds,
        });
        dimensionScoresJson[key] = {
          score: item.rating,
          evidenceCoverage: coverage,
          citedClaimIds: item.citedClaimIds,
        };
      }

      const computed = computeOpportunityScore(dimensionInputs);

      const { rows: inserted } = await c.query<ScoreRow>(
        `INSERT INTO opportunity_scores
           (idea_id, run_id, dimension_scores, overall_score, evidence_coverage, scoring_model_version)
         VALUES ($1, $2, $3::jsonb, $4, $5, $6)
         RETURNING id, idea_id, run_id, dimension_scores, overall_score,
                   evidence_coverage, scoring_model_version, created_at`,
        [
          ideaId,
          targetRunId,
          JSON.stringify(dimensionScoresJson),
          computed.overallScore,
          computed.evidenceCoverage,
          computed.scoringModelVersion,
        ],
      );

      return mapScoreRow(inserted[0]!);
    });
  },

  getOverview(workspaceId: string, ideaId: string): Promise<IdeaOverview> {
    return withWorkspace(workspaceId, async (c) => {
      const { rows: ideaRows } = await c.query(
        "SELECT id FROM ideas WHERE workspace_id = $1 AND id = $2",
        [workspaceId, ideaId],
      );
      if (!ideaRows[0]) {
        throw new HttpError(404, "idea_not_found", "Idea not found");
      }

      const { rows: runRows } = await c.query<{
        id: string;
        state: string;
        depth: string;
        created_at: Date | string;
        completed_at: Date | string | null;
      }>(
        `SELECT id, state, depth, created_at, completed_at
         FROM research_runs
         WHERE workspace_id = $1 AND idea_id = $2
         ORDER BY created_at DESC LIMIT 1`,
        [workspaceId, ideaId],
      );

      const { rows: scoreRows } = await c.query<{
        overall_score: string | number;
        evidence_coverage: string | number;
        scoring_model_version: string;
        created_at: Date | string;
      }>(
        `SELECT overall_score, evidence_coverage, scoring_model_version, created_at
         FROM opportunity_scores
         WHERE idea_id = $1
         ORDER BY created_at DESC LIMIT 1`,
        [ideaId],
      );

      const { rows: claimCountRows } = await c.query<{
        status: ClaimStatus;
        cnt: string | number;
      }>(
        `SELECT status, COUNT(*)::int AS cnt
         FROM claims
         WHERE idea_id = $1
         GROUP BY status`,
        [ideaId],
      );

      const claimCounts: Record<ClaimStatus | "total", number> = {
        total: 0,
        verified: 0,
        supported: 0,
        directional: 0,
        conflicting: 0,
        inferred: 0,
        assumption: 0,
        unverified: 0,
      };
      for (const r of claimCountRows) {
        const count = Number(r.cnt);
        if (r.status in claimCounts) {
          claimCounts[r.status] = count;
        }
        claimCounts.total += count;
      }

      const { rows: assumpRows } = await c.query<{ cnt: string | number }>(
        `SELECT COUNT(*)::int AS cnt
         FROM assumptions
         WHERE idea_id = $1 AND status IN ('unverified', 'testing')`,
        [ideaId],
      );

      const { rows: riskRows } = await c.query<{ statement: string }>(
        `SELECT statement FROM assumptions
         WHERE idea_id = $1 AND status IN ('unverified', 'weakened', 'rejected')
         ORDER BY CASE importance WHEN 'critical' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END, created_at DESC
         LIMIT 5`,
        [ideaId],
      );

      const latestRun = runRows[0]
        ? {
            id: runRows[0].id,
            state: runRows[0].state,
            depth: runRows[0].depth,
            createdAt: toIsoString(runRows[0].created_at),
            completedAt: runRows[0].completed_at
              ? toIsoString(runRows[0].completed_at)
              : null,
          }
        : null;

      const latestScore = scoreRows[0]
        ? {
            overallScore: Number(scoreRows[0].overall_score),
            evidenceCoverage: Number(scoreRows[0].evidence_coverage),
            scoringModelVersion: scoreRows[0].scoring_model_version,
            headline: formatHeadline(
              Number(scoreRows[0].overall_score),
              Number(scoreRows[0].evidence_coverage),
            ),
            createdAt: toIsoString(scoreRows[0].created_at),
          }
        : null;

      return {
        ideaId,
        latestRun,
        scorecard: latestScore,
        claimCounts,
        openAssumptionsCount: Number(assumpRows[0]?.cnt ?? 0),
        topRisks: riskRows.map((r) => r.statement),
      };
    });
  },
};
