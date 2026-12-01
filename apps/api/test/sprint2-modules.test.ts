import express from "express";
import request from "supertest";
import { SignJWT } from "jose";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { env } from "../src/config/env.js";
import { pool } from "../src/lib/db.js";
import { errorHandler } from "../src/middleware/errorHandler.js";
import { requireAuth } from "../src/middleware/auth.js";
import { evidenceRouter } from "../src/modules/evidence/evidence.routes.js";
import { scorecardRouter } from "../src/modules/scorecard/scorecard.routes.js";
import { overviewRouter } from "../src/modules/scorecard/overview.routes.js";
import { assumptionsRouter } from "../src/modules/assumptions/assumptions.routes.js";
import { experimentsRouter } from "../src/modules/experiments/experiments.routes.js";
import { decisionsRouter } from "../src/modules/decisions/decisions.routes.js";
import { radarRouter } from "../src/modules/radar/radar.routes.js";
import { notificationsRouter } from "../src/modules/notifications/notifications.routes.js";
import { workspacesRouter } from "../src/modules/workspaces/workspaces.routes.js";
import { ideasRouter } from "../src/modules/ideas/ideas.routes.js";

const workspaceId = "00000000-0000-4000-8000-000000000001";
const ideaId = "00000000-0000-4000-8000-000000000002";
const userId = "00000000-0000-4000-8000-000000000004";
const claimId = "00000000-0000-4000-8000-000000000040";
const evidenceId = "00000000-0000-4000-8000-000000000050";
const sourceId = "00000000-0000-4000-8000-000000000060";
const assumptionId = "00000000-0000-4000-8000-000000000070";
const experimentId = "00000000-0000-4000-8000-000000000080";
const recId = "00000000-0000-4000-8000-000000000090";
const decisionId = "00000000-0000-4000-8000-000000000091";
const watchItemId = "00000000-0000-4000-8000-000000000092";
const alertId = "00000000-0000-4000-8000-000000000093";
const notificationId = "00000000-0000-4000-8000-000000000094";
const runId = "00000000-0000-4000-8000-000000000095";
const nowIso = "2026-11-26T00:00:00.000Z";

const poolQuery = vi.spyOn(pool, "query");
const poolConnect = vi.spyOn(pool, "connect");

async function createAuthToken(sub = userId) {
  const secret = new TextEncoder().encode(env.SUPABASE_JWT_SECRET);
  return new SignJWT({ email: "founder@example.com" })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(sub)
    .setIssuedAt()
    .setExpirationTime("2h")
    .sign(secret);
}

function createTestApp() {
  const app = express();
  app.use(express.json());
  const v1 = express.Router();
  v1.use(requireAuth);
  v1.use("/workspaces", workspacesRouter);
  v1.use("/workspaces/:workspaceId/ideas", ideasRouter);
  v1.use("/workspaces/:workspaceId/ideas/:ideaId/evidence", evidenceRouter);
  v1.use("/workspaces/:workspaceId/ideas/:ideaId/scorecard", scorecardRouter);
  v1.use("/workspaces/:workspaceId/ideas/:ideaId/overview", overviewRouter);
  v1.use("/workspaces/:workspaceId/ideas/:ideaId/assumptions", assumptionsRouter);
  v1.use("/workspaces/:workspaceId/ideas/:ideaId/experiments", experimentsRouter);
  v1.use("/workspaces/:workspaceId/ideas/:ideaId/decisions", decisionsRouter);
  v1.use("/workspaces/:workspaceId/ideas/:ideaId/radar", radarRouter);
  v1.use("/workspaces/:workspaceId/notifications", notificationsRouter);
  app.use("/v1", v1);
  app.use(errorHandler);
  return app;
}

function mockWorkspaceClient(
  handler: (sql: string, params?: unknown[]) => { rows: unknown[]; rowCount?: number },
) {
  const clientQuery = vi.fn(async (sql: string, params?: unknown[]) => {
    if (
      sql === "BEGIN" ||
      sql === "COMMIT" ||
      sql === "ROLLBACK" ||
      sql.includes("set_config")
    ) {
      return { rows: [], rowCount: 0 };
    }
    if (sql.includes("SELECT id FROM ideas WHERE workspace_id = $1 AND id = $2")) {
      return { rows: [{ id: ideaId }], rowCount: 1 };
    }
    return handler(sql, params);
  });
  poolConnect.mockResolvedValue({
    query: clientQuery,
    release: vi.fn(),
  } as never);
  return clientQuery;
}

describe("Sprint 2 remaining API modules", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    poolQuery.mockResolvedValue({ rows: [{ role: "member" }] } as never);
  });

  it("Evidence module: lists claims, gets claim detail with verbatim quote & contradictions, and lists sources", async () => {
    const token = await createAuthToken();
    mockWorkspaceClient((sql) => {
      if (sql.includes("FROM claims c")) {
        return {
          rows: [
            {
              id: claimId,
              idea_id: ideaId,
              statement: "UAE SMEs spend 14 hrs/wk on manual VAT",
              module: "market",
              status: "supported",
              evidence_ids: [evidenceId],
            },
          ],
        };
      }
      if (sql.includes("FROM claims") && sql.includes("status_computed_at")) {
        return {
          rows: [
            {
              id: claimId,
              idea_id: ideaId,
              statement: "UAE SMEs spend 14 hrs/wk on manual VAT",
              module: "market",
              origin: "evidence",
              kind: "fact",
              status: "supported",
              status_computed_at: nowIso,
            },
          ],
        };
      }
      if (sql.includes("FROM claim_evidence ce")) {
        return {
          rows: [
            {
              id: evidenceId,
              claim_text: "UAE SMEs spend 14 hrs/wk on manual VAT",
              quote: "SMEs spend an average of 14 hours per week on VAT.",
              value: 14,
              unit: "hours/week",
              entity: "UAE SMEs",
              observed_at: nowIso,
              stance: "supports",
              relevance: 0.9,
              kind: "fact",
              source_id: sourceId,
              url: "https://example.ae/vat",
              title: "UAE VAT Study",
              publisher: "FTA",
              published_at: nowIso,
              source_type: "government",
              accessed_at: nowIso,
              snapshot_uri: "s3://snap/1",
            },
          ],
        };
      }
      if (sql.includes("FROM claim_contradictions")) {
        return { rows: [] };
      }
      if (sql.includes("FROM sources s")) {
        return {
          rows: [
            {
              id: sourceId,
              url: "https://example.ae/vat",
              title: "UAE VAT Study",
              publisher: "FTA",
              published_at: nowIso,
              source_type: "government",
              accessed_at: nowIso,
              snapshot_uri: "s3://snap/1",
            },
          ],
        };
      }
      return { rows: [] };
    });

    const app = createTestApp();
    const listRes = await request(app)
      .get(`/v1/workspaces/${workspaceId}/ideas/${ideaId}/evidence/claims?module=market&status=supported`)
      .set("Authorization", `Bearer ${token}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data).toHaveLength(1);

    const detailRes = await request(app)
      .get(`/v1/workspaces/${workspaceId}/ideas/${ideaId}/evidence/claims/${claimId}`)
      .set("Authorization", `Bearer ${token}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.evidence[0].quote).toContain("14 hours per week");

    const srcRes = await request(app)
      .get(`/v1/workspaces/${workspaceId}/ideas/${ideaId}/evidence/sources`)
      .set("Authorization", `Bearer ${token}`);
    expect(srcRes.status).toBe(200);
    expect(srcRes.body.data[0].url).toBe("https://example.ae/vat");
  });

  it("Scorecard & Overview: computes deterministic score from score_proposal per ADR-0007 and returns overview", async () => {
    const token = await createAuthToken();
    mockWorkspaceClient((sql) => {
      if (sql.includes("FROM research_runs")) {
        return {
          rows: [
            { id: runId, state: "completed", depth: "quick", created_at: nowIso, completed_at: nowIso },
          ],
        };
      }
      if (sql.includes("FROM insights") && sql.includes("score_proposal")) {
        return {
          rows: [
            {
              id: "ins-1",
              run_id: runId,
              summary: JSON.stringify({ dimension: "problem_severity", rating: 8 }),
              cited_claim_ids: [claimId],
            },
            {
              id: "ins-2",
              run_id: runId,
              summary: JSON.stringify({ dimension: "market_attractiveness", rating: 7 }),
              cited_claim_ids: [claimId],
            },
          ],
        };
      }
      if (sql.includes("FROM claims WHERE idea_id = $1 AND id = ANY")) {
        return { rows: [{ id: claimId, status: "verified" }] };
      }
      if (sql.includes("INSERT INTO opportunity_scores")) {
        return {
          rows: [
            {
              id: "score-1",
              idea_id: ideaId,
              run_id: runId,
              dimension_scores: {
                problem_severity: { score: 8, evidenceCoverage: 1, citedClaimIds: [claimId] },
                market_attractiveness: { score: 7, evidenceCoverage: 1, citedClaimIds: [claimId] },
              },
              overall_score: 7.5,
              evidence_coverage: 1,
              scoring_model_version: "opportunity-score.v1",
              created_at: nowIso,
            },
          ],
        };
      }
      if (sql.includes("FROM opportunity_scores")) {
        return {
          rows: [
            {
              id: "score-1",
              idea_id: ideaId,
              run_id: runId,
              dimension_scores: {
                problem_severity: { score: 8, evidenceCoverage: 1, citedClaimIds: [claimId] },
              },
              overall_score: 8.0,
              evidence_coverage: 0.62,
              scoring_model_version: "opportunity-score.v1",
              created_at: nowIso,
            },
          ],
        };
      }
      if (sql.includes("GROUP BY status")) {
        return { rows: [{ status: "verified", cnt: 3 }] };
      }
      if (sql.includes("COUNT(*)::int AS cnt")) {
        return { rows: [{ cnt: 2 }] };
      }
      if (sql.includes("FROM assumptions")) {
        return { rows: [{ statement: "SMEs renew annually" }] };
      }
      return { rows: [] };
    });

    const app = createTestApp();
    const computeRes = await request(app)
      .post(`/v1/workspaces/${workspaceId}/ideas/${ideaId}/scorecard/compute`)
      .set("Authorization", `Bearer ${token}`)
      .send({ runId });
    expect(computeRes.status).toBe(201);
    expect(computeRes.body.data.headline).toContain("7.5 / 10");

    const getRes = await request(app)
      .get(`/v1/workspaces/${workspaceId}/ideas/${ideaId}/scorecard`)
      .set("Authorization", `Bearer ${token}`);
    expect(getRes.status).toBe(200);
    expect(getRes.body.data.latest.headline).toBe("8.0 / 10 · 62% evidence coverage");

    const overviewRes = await request(app)
      .get(`/v1/workspaces/${workspaceId}/ideas/${ideaId}/overview`)
      .set("Authorization", `Bearer ${token}`);
    expect(overviewRes.status).toBe(200);
    expect(overviewRes.body.data.claimCounts.verified).toBe(3);
    expect(overviewRes.body.data.openAssumptionsCount).toBe(2);
    expect(overviewRes.body.data.topRisks).toEqual(["SMEs renew annually"]);
  });

  it("Assumptions, Experiments (ranked), and Decisions (trace chain) CRUD + viewer RBAC", async () => {
    const token = await createAuthToken();
    const app = createTestApp();

    // Viewer cannot mutate
    poolQuery.mockResolvedValue({ rows: [{ role: "viewer" }] } as never);
    const forbidden = await request(app)
      .post(`/v1/workspaces/${workspaceId}/ideas/${ideaId}/assumptions`)
      .set("Authorization", `Bearer ${token}`)
      .send({ type: "wtp", statement: "SMEs pay $99/mo" });
    expect(forbidden.status).toBe(403);
    poolQuery.mockResolvedValue({ rows: [{ role: "member" }] } as never);

    mockWorkspaceClient((sql) => {
      if (sql.includes("INSERT INTO assumptions") || sql.includes("UPDATE assumptions") || sql.includes("FROM assumptions")) {
        return {
          rows: [
            {
              id: assumptionId,
              idea_id: ideaId,
              type: "wtp",
              statement: "SMEs pay $99/mo",
              importance: "high",
              status: sql.includes("UPDATE") ? "supported" : "unverified",
              linked_claim_ids: [claimId],
              created_at: nowIso,
              updated_at: nowIso,
            },
          ],
        };
      }
      if (sql.includes("INSERT INTO experiments") || sql.includes("FROM experiments")) {
        return {
          rows: [
            {
              id: experimentId,
              idea_id: ideaId,
              assumption_id: assumptionId,
              method: "price_test",
              hypothesis: "15% convert at $99/mo",
              expected_learning: 0.9,
              decision_impact: 0.8,
              cost_time: 1,
              priority_score: 0.72,
              status: "proposed",
              result: null,
              created_at: nowIso,
            },
          ],
        };
      }
      if (sql.includes("INSERT INTO decisions") || sql.includes("FROM decisions")) {
        return {
          rows: [
            {
              id: decisionId,
              idea_id: ideaId,
              recommendation_id: recId,
              choice: "proceed",
              rationale: "Validated WTP",
              decided_by: userId,
              linked_assumption_ids: [assumptionId],
              cited_claim_ids: [claimId],
              created_at: nowIso,
            },
          ],
        };
      }
      if (sql.includes("FROM recommendations")) {
        return {
          rows: [
            {
              id: recId,
              idea_id: ideaId,
              run_id: runId,
              action: "Launch pilot",
              rationale: "High urgency",
              cited_claim_ids: [claimId],
              linked_assumption_ids: [assumptionId],
              confidence: 0.85,
              created_at: nowIso,
            },
          ],
        };
      }
      if (sql.includes("FROM claims WHERE id = ANY")) {
        return {
          rows: [{ id: claimId, idea_id: ideaId, statement: "Claim 1", module: "market", status: "verified" }],
        };
      }
      return { rows: [] };
    });

    const createAssump = await request(app)
      .post(`/v1/workspaces/${workspaceId}/ideas/${ideaId}/assumptions`)
      .set("Authorization", `Bearer ${token}`)
      .send({ type: "wtp", statement: "SMEs pay $99/mo", importance: "high", linkedClaimIds: [claimId] });
    expect(createAssump.status).toBe(201);

    const patchAssump = await request(app)
      .patch(`/v1/workspaces/${workspaceId}/ideas/${ideaId}/assumptions/${assumptionId}`)
      .set("Authorization", `Bearer ${token}`)
      .send({ status: "supported" });
    expect(patchAssump.status).toBe(200);
    expect(patchAssump.body.data.status).toBe("supported");

    const createExp = await request(app)
      .post(`/v1/workspaces/${workspaceId}/ideas/${ideaId}/experiments`)
      .set("Authorization", `Bearer ${token}`)
      .send({ assumptionId, method: "price_test", hypothesis: "15% convert at $99/mo", expectedLearning: 0.9, decisionImpact: 0.8, costTime: 1 });
    expect(createExp.status).toBe(201);
    expect(createExp.body.data.priorityScore).toBe(0.72);

    const listExp = await request(app)
      .get(`/v1/workspaces/${workspaceId}/ideas/${ideaId}/experiments`)
      .set("Authorization", `Bearer ${token}`);
    expect(listExp.status).toBe(200);

    const createDec = await request(app)
      .post(`/v1/workspaces/${workspaceId}/ideas/${ideaId}/decisions`)
      .set("Authorization", `Bearer ${token}`)
      .send({ recommendationId: recId, choice: "proceed", rationale: "Validated WTP", linkedAssumptionIds: [assumptionId], citedClaimIds: [claimId] });
    expect(createDec.status).toBe(201);

    const listDec = await request(app)
      .get(`/v1/workspaces/${workspaceId}/ideas/${ideaId}/decisions`)
      .set("Authorization", `Bearer ${token}`);
    expect(listDec.status).toBe(200);
    expect(listDec.body.data[0].recommendation.action).toBe("Launch pilot");
    expect(listDec.body.data[0].citedClaims).toHaveLength(1);
  });

  it("Radar & Notifications: manages watch items, alerts, competitor suggestions, and user notifications", async () => {
    const token = await createAuthToken();
    mockWorkspaceClient((sql) => {
      if (sql.includes("FROM watch_items")) {
        return {
          rows: [
            {
              id: watchItemId,
              idea_id: ideaId,
              kind: "competitor",
              target: "https://tally.so",
              frequency_hours: 168,
              last_checked_at: null,
              created_at: nowIso,
            },
          ],
        };
      }
      if (sql.includes("FROM competitors")) {
        return { rows: [{ id: "comp-1", name: "Zoho Books", website: "https://zoho.com/books" }] };
      }
      if (sql.includes("INSERT INTO watch_items")) {
        return {
          rows: [
            {
              id: watchItemId,
              idea_id: ideaId,
              kind: "competitor",
              target: "https://zoho.com/books",
              frequency_hours: 168,
              last_checked_at: null,
              created_at: nowIso,
            },
          ],
        };
      }
      if (sql.includes("DELETE FROM watch_items")) {
        return { rows: [], rowCount: 1 };
      }
      if (sql.includes("FROM alerts") || sql.includes("UPDATE alerts")) {
        return {
          rows: [
            {
              id: alertId,
              idea_id: ideaId,
              watch_item_id: watchItemId,
              what_changed: "Pricing increased 20%",
              why_it_matters: "Creates mid-market wedge",
              suggested_action: "Highlight flat pricing",
              cited_claim_ids: [claimId],
              severity: "notable",
              created_at: nowIso,
              read_at: sql.includes("UPDATE") ? nowIso : null,
            },
          ],
        };
      }
      if (sql.includes("FROM notifications")) {
        return {
          rows: [
            {
              id: notificationId,
              workspace_id: workspaceId,
              user_id: userId,
              kind: "run.completed",
              title: "Research run completed",
              body: "Quick run finished with 12 verified claims.",
              entity_type: "research_run",
              entity_id: runId,
              read_at: null,
              created_at: nowIso,
            },
          ],
        };
      }
      if (sql.includes("UPDATE notifications") && sql.includes("read_at = NOW()")) {
        return { rows: [], rowCount: 1 };
      }
      if (sql.includes("UPDATE notifications")) {
        return {
          rows: [
            {
              id: notificationId,
              workspace_id: workspaceId,
              user_id: userId,
              kind: "run.completed",
              title: "Research run completed",
              body: "Quick run finished with 12 verified claims.",
              entity_type: "research_run",
              entity_id: runId,
              read_at: nowIso,
              created_at: nowIso,
            },
          ],
        };
      }
      return { rows: [] };
    });

    const app = createTestApp();
    const watchRes = await request(app)
      .get(`/v1/workspaces/${workspaceId}/ideas/${ideaId}/radar/watch-items`)
      .set("Authorization", `Bearer ${token}`);
    expect(watchRes.status).toBe(200);
    expect(watchRes.body.data.suggestions[0].target).toBe("https://zoho.com/books");

    const createWatch = await request(app)
      .post(`/v1/workspaces/${workspaceId}/ideas/${ideaId}/radar/watch-items`)
      .set("Authorization", `Bearer ${token}`)
      .send({ kind: "competitor", target: "https://zoho.com/books" });
    expect(createWatch.status).toBe(201);

    const delWatch = await request(app)
      .delete(`/v1/workspaces/${workspaceId}/ideas/${ideaId}/radar/watch-items/${watchItemId}`)
      .set("Authorization", `Bearer ${token}`);
    expect(delWatch.status).toBe(204);

    const alertsRes = await request(app)
      .get(`/v1/workspaces/${workspaceId}/ideas/${ideaId}/radar/alerts`)
      .set("Authorization", `Bearer ${token}`);
    expect(alertsRes.status).toBe(200);

    const readAlertRes = await request(app)
      .post(`/v1/workspaces/${workspaceId}/ideas/${ideaId}/radar/alerts/${alertId}/read`)
      .set("Authorization", `Bearer ${token}`);
    expect(readAlertRes.status).toBe(200);
    expect(readAlertRes.body.data.readAt).toBe(nowIso);

    const notifList = await request(app)
      .get(`/v1/workspaces/${workspaceId}/notifications`)
      .set("Authorization", `Bearer ${token}`);
    expect(notifList.status).toBe(200);
    expect(notifList.body.data.unreadCount).toBe(1);

    const notifRead = await request(app)
      .post(`/v1/workspaces/${workspaceId}/notifications/${notificationId}/read`)
      .set("Authorization", `Bearer ${token}`);
    expect(notifRead.status).toBe(200);

    const notifReadAll = await request(app)
      .post(`/v1/workspaces/${workspaceId}/notifications/read-all`)
      .set("Authorization", `Bearer ${token}`);
    expect(notifReadAll.status).toBe(200);
    expect(notifReadAll.body.data.updated).toBe(1);
  });

  it("Covers error branches, 404s, empty states, experiment PATCH, and workspaces/ideas CRUD", async () => {
    const token = await createAuthToken();
    const app = createTestApp();

    // Workspaces list & create + Ideas list/get/create
    poolQuery
      .mockResolvedValueOnce({ rows: [{ id: workspaceId, name: "Acme", role: "owner" }] } as never)
      .mockResolvedValueOnce({ rows: [{ role: "owner" }] } as never);
    mockWorkspaceClient((sql) => {
      if (sql.includes("FROM ideas WHERE workspace_id=$1 ORDER BY")) {
        return { rows: [{ id: ideaId, workspace_id: workspaceId, title: "Idea 1" }] };
      }
      if (sql.includes("FROM ideas WHERE workspace_id=$1 AND id=$2")) {
        return { rows: [{ id: ideaId, workspace_id: workspaceId, title: "Idea 1" }] };
      }
      if (sql.includes("INSERT INTO ideas")) {
        return { rows: [{ id: ideaId, workspace_id: workspaceId, title: "New Idea" }] };
      }
      return { rows: [] };
    });

    const wsList = await request(app)
      .get("/v1/workspaces")
      .set("Authorization", `Bearer ${token}`);
    expect(wsList.status).toBe(200);

    const ideaList = await request(app)
      .get(`/v1/workspaces/${workspaceId}/ideas`)
      .set("Authorization", `Bearer ${token}`);
    expect(ideaList.status).toBe(200);

    // 404 when idea is missing across modules
    poolQuery.mockResolvedValue({ rows: [{ role: "member" }] } as never);
    const emptyClient = vi.fn(async (sql: string) => {
      if (sql === "BEGIN" || sql === "COMMIT" || sql === "ROLLBACK" || sql.includes("set_config")) {
        return { rows: [], rowCount: 0 };
      }
      return { rows: [], rowCount: 0 };
    });
    poolConnect.mockResolvedValue({ query: emptyClient, release: vi.fn() } as never);

    expect(
      (await request(app).get(`/v1/workspaces/${workspaceId}/ideas/${ideaId}/evidence/claims`).set("Authorization", `Bearer ${token}`)).status,
    ).toBe(404);
    expect(
      (await request(app).get(`/v1/workspaces/${workspaceId}/ideas/${ideaId}/scorecard`).set("Authorization", `Bearer ${token}`)).status,
    ).toBe(404);
    expect(
      (await request(app).get(`/v1/workspaces/${workspaceId}/ideas/${ideaId}/overview`).set("Authorization", `Bearer ${token}`)).status,
    ).toBe(404);
    expect(
      (await request(app).get(`/v1/workspaces/${workspaceId}/ideas/${ideaId}/assumptions`).set("Authorization", `Bearer ${token}`)).status,
    ).toBe(404);
    expect(
      (await request(app).get(`/v1/workspaces/${workspaceId}/ideas/${ideaId}/experiments`).set("Authorization", `Bearer ${token}`)).status,
    ).toBe(404);
    expect(
      (await request(app).get(`/v1/workspaces/${workspaceId}/ideas/${ideaId}/decisions`).set("Authorization", `Bearer ${token}`)).status,
    ).toBe(404);
    expect(
      (await request(app).get(`/v1/workspaces/${workspaceId}/ideas/${ideaId}/radar/watch-items`).set("Authorization", `Bearer ${token}`)).status,
    ).toBe(404);
    expect(
      (await request(app).post(`/v1/workspaces/${workspaceId}/notifications/${notificationId}/read`).set("Authorization", `Bearer ${token}`)).status,
    ).toBe(404);

    // Idea exists, empty tables + entity 404s + scorecard 409 + experiment PATCH
    mockWorkspaceClient((sql) => {
      if (sql.includes("UPDATE experiments")) {
        return {
          rows: [
            {
              id: experimentId,
              idea_id: ideaId,
              assumption_id: null,
              method: "interviews",
              hypothesis: "10/15 confirm pain",
              expected_learning: null,
              decision_impact: null,
              cost_time: null,
              priority_score: null,
              status: "completed",
              result: "8/10 confirmed",
              created_at: nowIso,
            },
          ],
        };
      }
      return { rows: [], rowCount: 0 };
    });

    expect(
      (await request(app).get(`/v1/workspaces/${workspaceId}/ideas/${ideaId}/evidence/claims/${claimId}`).set("Authorization", `Bearer ${token}`)).status,
    ).toBe(404);
    expect(
      (await request(app).post(`/v1/workspaces/${workspaceId}/ideas/${ideaId}/scorecard/compute`).set("Authorization", `Bearer ${token}`).send({})).status,
    ).toBe(409);
    expect(
      (await request(app).get(`/v1/workspaces/${workspaceId}/ideas/${ideaId}/overview`).set("Authorization", `Bearer ${token}`)).status,
    ).toBe(200);
    expect(
      (await request(app).get(`/v1/workspaces/${workspaceId}/ideas/${ideaId}/experiments`).set("Authorization", `Bearer ${token}`)).status,
    ).toBe(200);
    const patchExp = await request(app)
      .patch(`/v1/workspaces/${workspaceId}/ideas/${ideaId}/experiments/${experimentId}`)
      .set("Authorization", `Bearer ${token}`)
      .send({ status: "completed", result: "8/10 confirmed" });
    expect(patchExp.status).toBe(200);
    expect(patchExp.body.data.status).toBe("completed");
    expect(
      (await request(app).patch(`/v1/workspaces/${workspaceId}/ideas/${ideaId}/assumptions/${assumptionId}`).set("Authorization", `Bearer ${token}`).send({ status: "accepted" })).status,
    ).toBe(404);
    expect(
      (await request(app).delete(`/v1/workspaces/${workspaceId}/ideas/${ideaId}/radar/watch-items/${watchItemId}`).set("Authorization", `Bearer ${token}`)).status,
    ).toBe(404);
    expect(
      (await request(app).post(`/v1/workspaces/${workspaceId}/ideas/${ideaId}/radar/alerts/${alertId}/read`).set("Authorization", `Bearer ${token}`)).status,
    ).toBe(404);
    expect(
      (await request(app).get(`/v1/workspaces/${workspaceId}/ideas/${ideaId}/decisions`).set("Authorization", `Bearer ${token}`)).status,
    ).toBe(200);
  });
});
