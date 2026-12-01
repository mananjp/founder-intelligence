import type { Assumption, Claim, Decision, Recommendation } from "@fi/contracts";
import { withWorkspace } from "../../lib/db.js";
import { toIsoString } from "../../lib/claims.js";
import { HttpError } from "../../middleware/errorHandler.js";

export interface DecisionTrace extends Decision {
  recommendation: Recommendation | null;
  linkedAssumptions: Assumption[];
  citedClaims: Claim[];
}

type DecisionRow = {
  id: string;
  idea_id: string;
  recommendation_id: string | null;
  choice: string;
  rationale: string | null;
  decided_by: string;
  linked_assumption_ids: string[] | null;
  cited_claim_ids: string[] | null;
  created_at: Date | string;
};

export const decisionsRepo = {
  listWithTrace(workspaceId: string, ideaId: string): Promise<DecisionTrace[]> {
    return withWorkspace(workspaceId, async (c) => {
      const { rows: ideaRows } = await c.query(
        "SELECT id FROM ideas WHERE workspace_id = $1 AND id = $2",
        [workspaceId, ideaId],
      );
      if (!ideaRows[0]) throw new HttpError(404, "idea_not_found", "Idea not found");

      const { rows: decRows } = await c.query<DecisionRow>(
        `SELECT id, idea_id, recommendation_id, choice, rationale, decided_by,
                linked_assumption_ids, cited_claim_ids, created_at
         FROM decisions
         WHERE idea_id = $1
         ORDER BY created_at DESC`,
        [ideaId],
      );

      if (decRows.length === 0) return [];

      const recIds = decRows
        .map((d) => d.recommendation_id)
        .filter((id): id is string => Boolean(id));
      const assumpIds = Array.from(
        new Set(decRows.flatMap((d) => d.linked_assumption_ids ?? [])),
      );
      const claimIds = Array.from(
        new Set(decRows.flatMap((d) => d.cited_claim_ids ?? [])),
      );

      const recMap = new Map<string, Recommendation>();
      if (recIds.length > 0) {
        const { rows } = await c.query<{
          id: string;
          idea_id: string;
          run_id: string | null;
          action: string;
          rationale: string;
          cited_claim_ids: string[] | null;
          linked_assumption_ids: string[] | null;
          confidence: string | number | null;
          created_at: Date | string;
        }>(
          `SELECT id, idea_id, run_id, action, rationale, cited_claim_ids,
                  linked_assumption_ids, confidence, created_at
           FROM recommendations WHERE id = ANY($1::uuid[])`,
          [recIds],
        );
        for (const r of rows) {
          recMap.set(r.id, {
            id: r.id,
            ideaId: r.idea_id,
            runId: r.run_id ?? undefined,
            action: r.action,
            rationale: r.rationale,
            citedClaimIds: r.cited_claim_ids ?? [],
            linkedAssumptionIds: r.linked_assumption_ids ?? [],
            confidence: r.confidence !== null ? Number(r.confidence) : undefined,
            createdAt: toIsoString(r.created_at),
          });
        }
      }

      const assumpMap = new Map<string, Assumption>();
      if (assumpIds.length > 0) {
        const { rows } = await c.query<{
          id: string;
          idea_id: string;
          type: Assumption["type"];
          statement: string;
          importance: Assumption["importance"];
          status: Assumption["status"];
          linked_claim_ids: string[] | null;
          created_at: Date | string;
          updated_at: Date | string;
        }>(
          `SELECT id, idea_id, type, statement, importance, status, linked_claim_ids, created_at, updated_at
           FROM assumptions WHERE id = ANY($1::uuid[])`,
          [assumpIds],
        );
        for (const a of rows) {
          assumpMap.set(a.id, {
            id: a.id,
            ideaId: a.idea_id,
            type: a.type,
            statement: a.statement,
            importance: a.importance,
            status: a.status,
            linkedClaimIds: a.linked_claim_ids ?? [],
            createdAt: toIsoString(a.created_at),
            updatedAt: toIsoString(a.updated_at),
          });
        }
      }

      const claimMap = new Map<string, Claim>();
      if (claimIds.length > 0) {
        const { rows } = await c.query<{
          id: string;
          idea_id: string;
          statement: string;
          module: Claim["module"];
          status: Claim["status"];
        }>(
          `SELECT id, idea_id, statement, module, status
           FROM claims WHERE id = ANY($1::uuid[])`,
          [claimIds],
        );
        for (const cl of rows) {
          claimMap.set(cl.id, {
            id: cl.id,
            ideaId: cl.idea_id,
            statement: cl.statement,
            module: cl.module,
            status: cl.status,
            evidenceIds: [],
          });
        }
      }

      return decRows.map((d) => ({
        id: d.id,
        ideaId: d.idea_id,
        recommendationId: d.recommendation_id ?? undefined,
        choice: d.choice,
        rationale: d.rationale ?? undefined,
        decidedBy: d.decided_by,
        linkedAssumptionIds: d.linked_assumption_ids ?? [],
        citedClaimIds: d.cited_claim_ids ?? [],
        createdAt: toIsoString(d.created_at),
        recommendation: d.recommendation_id
          ? (recMap.get(d.recommendation_id) ?? null)
          : null,
        linkedAssumptions: (d.linked_assumption_ids ?? [])
          .map((id) => assumpMap.get(id))
          .filter((v): v is Assumption => Boolean(v)),
        citedClaims: (d.cited_claim_ids ?? [])
          .map((id) => claimMap.get(id))
          .filter((v): v is Claim => Boolean(v)),
      }));
    });
  },

  create(
    workspaceId: string,
    ideaId: string,
    userId: string,
    input: {
      recommendationId?: string;
      choice: string;
      rationale?: string;
      linkedAssumptionIds: string[];
      citedClaimIds: string[];
    },
  ): Promise<Decision> {
    return withWorkspace(workspaceId, async (c) => {
      const { rows: ideaRows } = await c.query(
        "SELECT id FROM ideas WHERE workspace_id = $1 AND id = $2",
        [workspaceId, ideaId],
      );
      if (!ideaRows[0]) throw new HttpError(404, "idea_not_found", "Idea not found");

      const { rows } = await c.query<DecisionRow>(
        `INSERT INTO decisions
           (idea_id, recommendation_id, choice, rationale, decided_by, linked_assumption_ids, cited_claim_ids)
         VALUES ($1, $2, $3, $4, $5, $6::uuid[], $7::uuid[])
         RETURNING id, idea_id, recommendation_id, choice, rationale, decided_by,
                   linked_assumption_ids, cited_claim_ids, created_at`,
        [
          ideaId,
          input.recommendationId ?? null,
          input.choice,
          input.rationale ?? null,
          userId,
          input.linkedAssumptionIds,
          input.citedClaimIds,
        ],
      );
      const d = rows[0]!;
      return {
        id: d.id,
        ideaId: d.idea_id,
        recommendationId: d.recommendation_id ?? undefined,
        choice: d.choice,
        rationale: d.rationale ?? undefined,
        decidedBy: d.decided_by,
        linkedAssumptionIds: d.linked_assumption_ids ?? [],
        citedClaimIds: d.cited_claim_ids ?? [],
        createdAt: toIsoString(d.created_at),
      };
    });
  },
};
