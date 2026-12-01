import type { Experiment } from "@fi/contracts";
import { rankExperiments } from "@fi/scoring";
import { withWorkspace } from "../../lib/db.js";
import { toIsoString } from "../../lib/claims.js";
import { HttpError } from "../../middleware/errorHandler.js";

type ExperimentRow = {
  id: string;
  idea_id: string;
  assumption_id: string | null;
  method: Experiment["method"];
  hypothesis: string;
  expected_learning: string | number | null;
  decision_impact: string | number | null;
  cost_time: string | number | null;
  priority_score: string | number | null;
  status: Experiment["status"];
  result: string | null;
  created_at: Date | string;
};

function mapRow(row: ExperimentRow): Experiment {
  return {
    id: row.id,
    ideaId: row.idea_id,
    assumptionId: row.assumption_id ?? undefined,
    method: row.method,
    hypothesis: row.hypothesis,
    expectedLearning:
      row.expected_learning !== null ? Number(row.expected_learning) : undefined,
    decisionImpact:
      row.decision_impact !== null ? Number(row.decision_impact) : undefined,
    costTime: row.cost_time !== null ? Number(row.cost_time) : undefined,
    priorityScore:
      row.priority_score !== null ? Number(row.priority_score) : undefined,
    status: row.status,
    result: row.result ?? undefined,
    createdAt: toIsoString(row.created_at),
  };
}

export const experimentsRepo = {
  listRanked(workspaceId: string, ideaId: string): Promise<Experiment[]> {
    return withWorkspace(workspaceId, async (c) => {
      const { rows: ideaRows } = await c.query(
        "SELECT id FROM ideas WHERE workspace_id = $1 AND id = $2",
        [workspaceId, ideaId],
      );
      if (!ideaRows[0]) throw new HttpError(404, "idea_not_found", "Idea not found");

      const { rows } = await c.query<ExperimentRow>(
        `SELECT id, idea_id, assumption_id, method, hypothesis,
                expected_learning, decision_impact, cost_time, priority_score,
                status, result, created_at
         FROM experiments
         WHERE idea_id = $1
         ORDER BY created_at DESC`,
        [ideaId],
      );

      const mapped = rows.map(mapRow);
      if (mapped.length === 0) return [];

      const ranked = rankExperiments(
        mapped.map((e) => ({
          id: e.id,
          expectedLearning: e.expectedLearning ?? 0.5,
          decisionImpact: e.decisionImpact ?? 0.5,
          costTime: e.costTime ?? 1,
        })),
      );
      const byId = new Map(mapped.map((e) => [e.id, e]));
      return ranked.map((r) => ({
        ...byId.get(r.id)!,
        priorityScore: r.priorityScore,
      }));
    });
  },

  create(
    workspaceId: string,
    ideaId: string,
    input: {
      assumptionId?: string;
      method: Experiment["method"];
      hypothesis: string;
      expectedLearning: number;
      decisionImpact: number;
      costTime: number;
    },
  ): Promise<Experiment> {
    return withWorkspace(workspaceId, async (c) => {
      const { rows: ideaRows } = await c.query(
        "SELECT id FROM ideas WHERE workspace_id = $1 AND id = $2",
        [workspaceId, ideaId],
      );
      if (!ideaRows[0]) throw new HttpError(404, "idea_not_found", "Idea not found");

      const [ranked] = rankExperiments([
        {
          id: "new",
          expectedLearning: input.expectedLearning,
          decisionImpact: input.decisionImpact,
          costTime: input.costTime,
        },
      ]);

      const { rows } = await c.query<ExperimentRow>(
        `INSERT INTO experiments
           (idea_id, assumption_id, method, hypothesis, expected_learning, decision_impact, cost_time, priority_score)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING id, idea_id, assumption_id, method, hypothesis,
                   expected_learning, decision_impact, cost_time, priority_score,
                   status, result, created_at`,
        [
          ideaId,
          input.assumptionId ?? null,
          input.method,
          input.hypothesis,
          input.expectedLearning,
          input.decisionImpact,
          input.costTime,
          ranked!.priorityScore,
        ],
      );
      return mapRow(rows[0]!);
    });
  },

  update(
    workspaceId: string,
    ideaId: string,
    experimentId: string,
    patch: { status?: Experiment["status"]; result?: string },
  ): Promise<Experiment> {
    return withWorkspace(workspaceId, async (c) => {
      const { rows: ideaRows } = await c.query(
        "SELECT id FROM ideas WHERE workspace_id = $1 AND id = $2",
        [workspaceId, ideaId],
      );
      if (!ideaRows[0]) throw new HttpError(404, "idea_not_found", "Idea not found");

      const { rows } = await c.query<ExperimentRow>(
        `UPDATE experiments
         SET status = COALESCE($3, status),
             result = COALESCE($4, result)
         WHERE idea_id = $1 AND id = $2
         RETURNING id, idea_id, assumption_id, method, hypothesis,
                   expected_learning, decision_impact, cost_time, priority_score,
                   status, result, created_at`,
        [ideaId, experimentId, patch.status ?? null, patch.result ?? null],
      );
      if (!rows[0]) {
        throw new HttpError(404, "experiment_not_found", "Experiment not found");
      }
      return mapRow(rows[0]);
    });
  },
};
