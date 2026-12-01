import type { Assumption } from "@fi/contracts";
import { withWorkspace } from "../../lib/db.js";
import { toIsoString } from "../../lib/claims.js";
import { HttpError } from "../../middleware/errorHandler.js";

type AssumptionRow = {
  id: string;
  idea_id: string;
  type: Assumption["type"];
  statement: string;
  importance: Assumption["importance"];
  status: Assumption["status"];
  linked_claim_ids: string[] | null;
  created_at: Date | string;
  updated_at: Date | string;
};

function mapRow(row: AssumptionRow): Assumption {
  return {
    id: row.id,
    ideaId: row.idea_id,
    type: row.type,
    statement: row.statement,
    importance: row.importance,
    status: row.status,
    linkedClaimIds: row.linked_claim_ids ?? [],
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at),
  };
}

export const assumptionsRepo = {
  list(workspaceId: string, ideaId: string): Promise<Assumption[]> {
    return withWorkspace(workspaceId, async (c) => {
      const { rows: ideaRows } = await c.query(
        "SELECT id FROM ideas WHERE workspace_id = $1 AND id = $2",
        [workspaceId, ideaId],
      );
      if (!ideaRows[0]) throw new HttpError(404, "idea_not_found", "Idea not found");

      const { rows } = await c.query<AssumptionRow>(
        `SELECT id, idea_id, type, statement, importance, status, linked_claim_ids, created_at, updated_at
         FROM assumptions
         WHERE idea_id = $1
         ORDER BY created_at DESC`,
        [ideaId],
      );
      return rows.map(mapRow);
    });
  },

  create(
    workspaceId: string,
    ideaId: string,
    input: {
      type: Assumption["type"];
      statement: string;
      importance: Assumption["importance"];
      linkedClaimIds: string[];
    },
  ): Promise<Assumption> {
    return withWorkspace(workspaceId, async (c) => {
      const { rows: ideaRows } = await c.query(
        "SELECT id FROM ideas WHERE workspace_id = $1 AND id = $2",
        [workspaceId, ideaId],
      );
      if (!ideaRows[0]) throw new HttpError(404, "idea_not_found", "Idea not found");

      const { rows } = await c.query<AssumptionRow>(
        `INSERT INTO assumptions (idea_id, type, statement, importance, linked_claim_ids)
         VALUES ($1, $2, $3, $4, $5::uuid[])
         RETURNING id, idea_id, type, statement, importance, status, linked_claim_ids, created_at, updated_at`,
        [ideaId, input.type, input.statement, input.importance, input.linkedClaimIds],
      );
      return mapRow(rows[0]!);
    });
  },

  update(
    workspaceId: string,
    ideaId: string,
    assumptionId: string,
    patch: {
      statement?: string;
      importance?: Assumption["importance"];
      status?: Assumption["status"];
      linkedClaimIds?: string[];
    },
  ): Promise<Assumption> {
    return withWorkspace(workspaceId, async (c) => {
      const { rows: ideaRows } = await c.query(
        "SELECT id FROM ideas WHERE workspace_id = $1 AND id = $2",
        [workspaceId, ideaId],
      );
      if (!ideaRows[0]) throw new HttpError(404, "idea_not_found", "Idea not found");

      const { rows } = await c.query<AssumptionRow>(
        `UPDATE assumptions
         SET statement = COALESCE($3, statement),
             importance = COALESCE($4, importance),
             status = COALESCE($5, status),
             linked_claim_ids = COALESCE($6::uuid[], linked_claim_ids),
             updated_at = NOW()
         WHERE idea_id = $1 AND id = $2
         RETURNING id, idea_id, type, statement, importance, status, linked_claim_ids, created_at, updated_at`,
        [
          ideaId,
          assumptionId,
          patch.statement ?? null,
          patch.importance ?? null,
          patch.status ?? null,
          patch.linkedClaimIds ?? null,
        ],
      );
      if (!rows[0]) {
        throw new HttpError(404, "assumption_not_found", "Assumption not found");
      }
      return mapRow(rows[0]);
    });
  },
};
