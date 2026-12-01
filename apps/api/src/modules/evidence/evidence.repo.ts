import type { Claim } from "@fi/contracts";
import { withWorkspace } from "../../lib/db.js";
import { toIsoString } from "../../lib/claims.js";
import { HttpError } from "../../middleware/errorHandler.js";
import type { ListClaimsQuery } from "./evidence.schema.js";

export interface EvidenceSourceItem {
  id: string;
  url: string;
  title: string | null;
  publisher: string | null;
  publishedAt: string | null;
  sourceType: string;
  accessedAt: string;
  snapshotUri: string | null;
}

export interface ClaimEvidenceItem {
  id: string;
  claimText: string;
  quote: string;
  value: number | null;
  unit: string | null;
  entity: string | null;
  observedAt: string | null;
  stance: string;
  relevance: number;
  kind: string;
  source: EvidenceSourceItem;
}

export interface ClaimContradictionItem {
  claimId: string;
  statement: string;
  status: Claim["status"];
  note: string | null;
}

export interface ClaimDetail extends Claim {
  origin: string;
  kind: string;
  statusComputedAt: string;
  evidence: ClaimEvidenceItem[];
  contradictions: ClaimContradictionItem[];
}

export const evidenceRepo = {
  async ensureIdea(workspaceId: string, ideaId: string): Promise<void> {
    await withWorkspace(workspaceId, async (c) => {
      const { rows } = await c.query(
        "SELECT id FROM ideas WHERE workspace_id = $1 AND id = $2",
        [workspaceId, ideaId],
      );
      if (!rows[0]) {
        throw new HttpError(404, "idea_not_found", "Idea not found");
      }
    });
  },

  listClaims(
    workspaceId: string,
    ideaId: string,
    query: ListClaimsQuery = {},
  ): Promise<Claim[]> {
    return withWorkspace(workspaceId, async (c) => {
      const { rows: ideaRows } = await c.query(
        "SELECT id FROM ideas WHERE workspace_id = $1 AND id = $2",
        [workspaceId, ideaId],
      );
      if (!ideaRows[0]) {
        throw new HttpError(404, "idea_not_found", "Idea not found");
      }

      const params: unknown[] = [ideaId];
      let sql = `
        SELECT c.id, c.idea_id, c.statement, c.module, c.status,
               COALESCE(array_agg(ce.evidence_id) FILTER (WHERE ce.evidence_id IS NOT NULL), '{}') AS evidence_ids
        FROM claims c
        LEFT JOIN claim_evidence ce ON ce.claim_id = c.id
        WHERE c.idea_id = $1
      `;
      if (query.module) {
        params.push(query.module);
        sql += ` AND c.module = $${params.length}`;
      }
      if (query.status) {
        params.push(query.status);
        sql += ` AND c.status = $${params.length}`;
      }
      sql += " GROUP BY c.id ORDER BY c.created_at DESC";

      const { rows } = await c.query<{
        id: string;
        idea_id: string;
        statement: string;
        module: Claim["module"];
        status: Claim["status"];
        evidence_ids: string[] | null;
      }>(sql, params);

      return rows.map((r) => ({
        id: r.id,
        ideaId: r.idea_id,
        statement: r.statement,
        module: r.module,
        status: r.status,
        evidenceIds: r.evidence_ids ?? [],
      }));
    });
  },

  getClaimDetail(
    workspaceId: string,
    ideaId: string,
    claimId: string,
  ): Promise<ClaimDetail> {
    return withWorkspace(workspaceId, async (c) => {
      const { rows: ideaRows } = await c.query(
        "SELECT id FROM ideas WHERE workspace_id = $1 AND id = $2",
        [workspaceId, ideaId],
      );
      if (!ideaRows[0]) {
        throw new HttpError(404, "idea_not_found", "Idea not found");
      }

      const { rows: claimRows } = await c.query<{
        id: string;
        idea_id: string;
        statement: string;
        module: Claim["module"];
        origin: string;
        kind: string;
        status: Claim["status"];
        status_computed_at: Date | string;
      }>(
        `SELECT id, idea_id, statement, module, origin, kind, status, status_computed_at
         FROM claims
         WHERE idea_id = $1 AND id = $2`,
        [ideaId, claimId],
      );
      if (!claimRows[0]) {
        throw new HttpError(404, "claim_not_found", "Claim not found");
      }
      const claim = claimRows[0];

      const { rows: evRows } = await c.query<{
        id: string;
        claim_text: string;
        quote: string;
        value: string | number | null;
        unit: string | null;
        entity: string | null;
        observed_at: Date | string | null;
        stance: string;
        relevance: string | number;
        kind: string;
        source_id: string;
        url: string;
        title: string | null;
        publisher: string | null;
        published_at: Date | string | null;
        source_type: string;
        accessed_at: Date | string;
        snapshot_uri: string | null;
      }>(
        `SELECT e.id, e.claim_text, e.quote, e.value, e.unit, e.entity, e.observed_at,
                e.stance, e.relevance, e.kind,
                s.id AS source_id, s.url, s.title, s.publisher, s.published_at,
                s.source_type, s.accessed_at, s.snapshot_uri
         FROM claim_evidence ce
         JOIN evidence e ON e.id = ce.evidence_id
         JOIN sources s ON s.id = e.source_id
         WHERE ce.claim_id = $1
         ORDER BY e.relevance DESC, e.created_at DESC`,
        [claimId],
      );

      const { rows: contraRows } = await c.query<{
        claim_id: string;
        statement: string;
        status: Claim["status"];
        note: string | null;
      }>(
        `SELECT cc.contradicts_claim_id AS claim_id, c2.statement, c2.status, cc.note
         FROM claim_contradictions cc
         JOIN claims c2 ON c2.id = cc.contradicts_claim_id
         WHERE cc.claim_id = $1
         UNION
         SELECT cc.claim_id AS claim_id, c2.statement, c2.status, cc.note
         FROM claim_contradictions cc
         JOIN claims c2 ON c2.id = cc.claim_id
         WHERE cc.contradicts_claim_id = $1`,
        [claimId],
      );

      const evidence: ClaimEvidenceItem[] = evRows.map((r) => ({
        id: r.id,
        claimText: r.claim_text,
        quote: r.quote,
        value: r.value !== null ? Number(r.value) : null,
        unit: r.unit,
        entity: r.entity,
        observedAt: r.observed_at ? toIsoString(r.observed_at) : null,
        stance: r.stance,
        relevance: Number(r.relevance),
        kind: r.kind,
        source: {
          id: r.source_id,
          url: r.url,
          title: r.title,
          publisher: r.publisher,
          publishedAt: r.published_at ? toIsoString(r.published_at) : null,
          sourceType: r.source_type,
          accessedAt: toIsoString(r.accessed_at),
          snapshotUri: r.snapshot_uri,
        },
      }));

      return {
        id: claim.id,
        ideaId: claim.idea_id,
        statement: claim.statement,
        module: claim.module,
        status: claim.status,
        origin: claim.origin,
        kind: claim.kind,
        statusComputedAt: toIsoString(claim.status_computed_at),
        evidenceIds: evidence.map((e) => e.id),
        evidence,
        contradictions: contraRows.map((cr) => ({
          claimId: cr.claim_id,
          statement: cr.statement,
          status: cr.status,
          note: cr.note,
        })),
      };
    });
  },

  listSources(workspaceId: string, ideaId: string): Promise<EvidenceSourceItem[]> {
    return withWorkspace(workspaceId, async (c) => {
      const { rows: ideaRows } = await c.query(
        "SELECT id FROM ideas WHERE workspace_id = $1 AND id = $2",
        [workspaceId, ideaId],
      );
      if (!ideaRows[0]) {
        throw new HttpError(404, "idea_not_found", "Idea not found");
      }

      const { rows } = await c.query<{
        id: string;
        url: string;
        title: string | null;
        publisher: string | null;
        published_at: Date | string | null;
        source_type: string;
        accessed_at: Date | string;
        snapshot_uri: string | null;
      }>(
        `SELECT DISTINCT s.id, s.url, s.title, s.publisher, s.published_at,
                         s.source_type, s.accessed_at, s.snapshot_uri
         FROM sources s
         JOIN evidence e ON e.source_id = s.id
         JOIN research_runs rr ON rr.id = e.run_id
         WHERE rr.workspace_id = $1 AND rr.idea_id = $2
         ORDER BY s.accessed_at DESC`,
        [workspaceId, ideaId],
      );

      return rows.map((r) => ({
        id: r.id,
        url: r.url,
        title: r.title,
        publisher: r.publisher,
        publishedAt: r.published_at ? toIsoString(r.published_at) : null,
        sourceType: r.source_type,
        accessedAt: toIsoString(r.accessed_at),
        snapshotUri: r.snapshot_uri,
      }));
    });
  },
};
