import {
  Claim,
  ClaimStatus,
  Competitor,
  CompetitorClass,
  CompetitorDetail,
  CreateIdea,
  CustomerSegment,
  CustomerSegmentDetail,
  CreateReportBody,
  FinalizeInterviewBriefBody,
  InterviewSessionState,
  InterviewTurn,
  InterviewTurnRole,
  PostInterviewTurnBody,
  PostInterviewTurnResponse,
  QuickBriefReport,
  QuickBriefSections,
  Report,
  ReportKind,
  ResearchBrief,
  ResearchDepth,
  ResearchRun,
  RunEvent,
  RunState,
  Signal,
  SignalDetail,
  SignalStrength,
  SignalType,
  StartResearchRun,
  WorkspaceUsage,
} from "@fi/contracts";
import {
  extendZodWithOpenApi,
  OpenAPIRegistry,
  OpenApiGeneratorV31,
} from "@asteasolutions/zod-to-openapi";
import { z } from "zod";

extendZodWithOpenApi(z);

const contractSchemas = [
  CreateIdea,
  CreateReportBody,
  ReportKind,
  Report,
  QuickBriefSections,
  QuickBriefReport,
  ResearchDepth,
  RunState,
  StartResearchRun,
  ResearchRun,
  InterviewTurnRole,
  InterviewTurn,
  PostInterviewTurnBody,
  PostInterviewTurnResponse,
  ResearchBrief,
  FinalizeInterviewBriefBody,
  InterviewSessionState,
  WorkspaceUsage,
  ClaimStatus,
  Claim,
  CompetitorClass,
  Competitor,
  CompetitorDetail,
  CustomerSegment,
  CustomerSegmentDetail,
  SignalType,
  SignalStrength,
  Signal,
  SignalDetail,
];
for (const schema of contractSchemas) {
  const proto = Object.getPrototypeOf(schema);
  if (proto && !proto.openapi) {
    proto.openapi = (z.ZodType.prototype as any).openapi;
  }
  if (!(schema as any).openapi) {
    (schema as any).openapi = (z.ZodType.prototype as any).openapi;
  }
}

const registry = new OpenAPIRegistry();

const createIdeaSchema = registry.register("CreateIdea", CreateIdea);
const researchDepthSchema = registry.register("ResearchDepth", ResearchDepth);
const runStateSchema = registry.register("RunState", RunState);
const startResearchRunSchema = registry.register(
  "StartResearchRun",
  StartResearchRun,
);
const runEventSchema = registry.register("RunEvent", RunEvent);
const interviewTurnRoleSchema = registry.register(
  "InterviewTurnRole",
  InterviewTurnRole,
);
const interviewTurnSchema = registry.register(
  "InterviewTurn",
  InterviewTurn,
);
const postInterviewTurnBodySchema = registry.register(
  "PostInterviewTurnBody",
  PostInterviewTurnBody,
);
const researchBriefSchema = registry.register(
  "ResearchBrief",
  ResearchBrief,
);
const finalizeInterviewBriefBodySchema = registry.register(
  "FinalizeInterviewBriefBody",
  FinalizeInterviewBriefBody,
);
const interviewSessionStateSchema = registry.register(
  "InterviewSessionState",
  InterviewSessionState,
);
const postInterviewTurnResponseSchema = registry.register(
  "PostInterviewTurnResponse",
  PostInterviewTurnResponse,
);
const workspaceUsageSchema = registry.register(
  "WorkspaceUsage",
  WorkspaceUsage,
);
const competitorClassSchema = registry.register(
  "CompetitorClass",
  CompetitorClass,
);
const competitorSchema = registry.register("Competitor", Competitor);
const competitorDetailSchema = registry.register(
  "CompetitorDetail",
  CompetitorDetail,
);
const customerSegmentSchema = registry.register(
  "CustomerSegment",
  CustomerSegment,
);
const customerSegmentDetailSchema = registry.register(
  "CustomerSegmentDetail",
  CustomerSegmentDetail,
);
const signalTypeSchema = registry.register("SignalType", SignalType);
const signalStrengthSchema = registry.register(
  "SignalStrength",
  SignalStrength,
);
const signalSchema = registry.register("Signal", Signal);
const signalDetailSchema = registry.register("SignalDetail", SignalDetail);
const reportKindSchema = registry.register("ReportKind", ReportKind);
const createReportBodySchema = registry.register(
  "CreateReportBody",
  CreateReportBody,
);
const reportSchema = registry.register("Report", Report);
const quickBriefSectionsSchema = registry.register(
  "QuickBriefSections",
  QuickBriefSections,
);
const quickBriefReportSchema = registry.register(
  "QuickBriefReport",
  QuickBriefReport,
);

registry.registerComponent("securitySchemes", "bearerAuth", {
  type: "http",
  scheme: "bearer",
  bearerFormat: "JWT",
  description: "Supabase JWT sent in the Authorization header as a Bearer token.",
});

const workspaceParams = z.object({ workspaceId: z.string() });
const ideaParams = workspaceParams.extend({ ideaId: z.string() });
const runParams = ideaParams.extend({ runId: z.string() });
const competitorParams = ideaParams.extend({ competitorId: z.string() });
const segmentParams = ideaParams.extend({ segmentId: z.string() });
const signalParams = ideaParams.extend({ signalId: z.string() });
const reportParams = ideaParams.extend({ reportId: z.string() });
const claimParams = ideaParams.extend({ claimId: z.string() });
const assumptionParams = ideaParams.extend({ assumptionId: z.string() });
const experimentParams = ideaParams.extend({ experimentId: z.string() });
const watchItemParams = ideaParams.extend({ watchItemId: z.string() });
const alertParams = ideaParams.extend({ alertId: z.string() });
const notificationParams = workspaceParams.extend({
  notificationId: z.string(),
});

const workspaceItemSchema = registry.register(
  "WorkspaceItem",
  z.object({
    id: z.string().uuid(),
    name: z.string(),
    role: z.string(),
  }),
);
const workspaceCreatedSchema = registry.register(
  "WorkspaceCreated",
  z.object({ id: z.string().uuid(), name: z.string() }),
);
const ideaRecordSchema = registry.register(
  "IdeaRecord",
  z.object({
    id: z.string().uuid(),
    workspace_id: z.string().uuid(),
    created_by: z.string().uuid(),
    title: z.string(),
    raw_description: z.string(),
    category: z.string().nullable(),
    geography: z.array(z.string()),
    stage: z.enum(["exploring", "validating", "building", "live"]),
    status: z.string(),
    created_at: z.string().datetime(),
    updated_at: z.string().datetime(),
  }),
);
const researchRunSchema = registry.register(
  "ResearchRun",
  z.object({
    id: z.string().uuid(),
    state: runStateSchema,
    depth: researchDepthSchema,
  }),
);

const workspaceListResponse = registry.register(
  "WorkspaceListResponse",
  z.object({ data: z.array(workspaceItemSchema) }),
);
const workspaceCreatedResponse = registry.register(
  "WorkspaceCreatedResponse",
  z.object({ data: workspaceCreatedSchema }),
);
const ideaListResponse = registry.register(
  "IdeaListResponse",
  z.object({ data: z.array(ideaRecordSchema) }),
);
const ideaResponse = registry.register(
  "IdeaResponse",
  z.object({ data: ideaRecordSchema }),
);
const researchRunResponse = registry.register(
  "ResearchRunResponse",
  z.object({ data: researchRunSchema }),
);
const researchRunListResponse = registry.register(
  "ResearchRunListResponse",
  z.object({ data: z.array(researchRunSchema) }),
);
const healthResponse = registry.register(
  "HealthResponse",
  z.object({ status: z.literal("ok") }),
);
const readinessResponse = registry.register(
  "ReadinessResponse",
  z.object({
    status: z.enum(["ready", "degraded"]),
    checks: z.object({ db: z.boolean(), redis: z.boolean() }),
  }),
);

const interviewStateResponse = registry.register(
  "InterviewStateResponse",
  z.object({ data: interviewSessionStateSchema }),
);
const postInterviewTurnDataResponse = registry.register(
  "PostInterviewTurnDataResponse",
  z.object({ data: postInterviewTurnResponseSchema }),
);
const researchBriefResponse = registry.register(
  "ResearchBriefResponse",
  z.object({ data: researchBriefSchema }),
);
const competitorListResponse = registry.register(
  "CompetitorListResponse",
  z.object({ data: z.array(competitorSchema) }),
);
const competitorDetailResponse = registry.register(
  "CompetitorDetailResponse",
  z.object({ data: competitorDetailSchema }),
);
const customerSegmentListResponse = registry.register(
  "CustomerSegmentListResponse",
  z.object({ data: z.array(customerSegmentSchema) }),
);
const customerSegmentDetailResponse = registry.register(
  "CustomerSegmentDetailResponse",
  z.object({ data: customerSegmentDetailSchema }),
);
const signalListResponse = registry.register(
  "SignalListResponse",
  z.object({ data: z.array(signalSchema) }),
);
const signalDetailResponse = registry.register(
  "SignalDetailResponse",
  z.object({ data: signalDetailSchema }),
);
const reportResponse = registry.register(
  "ReportResponse",
  z.object({ data: reportSchema }),
);
const reportListResponse = registry.register(
  "ReportListResponse",
  z.object({ data: z.array(reportSchema) }),
);
void reportKindSchema;
void quickBriefSectionsSchema;
void quickBriefReportSchema;

const jsonContent = (schema: z.ZodTypeAny) => ({
  "application/json": { schema },
});
const bearerSecurity = [{ bearerAuth: [] }];

registry.registerPath({
  method: "get",
  path: "/health",
  operationId: "getHealth",
  summary: "Get API health",
  description: "Returns the API process health status. This endpoint is public.",
  tags: ["Health"],
  responses: {
    200: { description: "API is healthy.", content: jsonContent(healthResponse) },
  },
});

registry.registerPath({
  method: "get",
  path: "/health/ready",
  operationId: "getReadiness",
  summary: "Check API dependencies",
  description: "Checks PostgreSQL and Redis readiness. This endpoint is public.",
  tags: ["Health"],
  responses: {
    200: {
      description: "API and dependencies are ready.",
      content: jsonContent(readinessResponse),
    },
    503: {
      description: "One or more dependencies are unavailable.",
      content: jsonContent(readinessResponse),
    },
  },
});

registry.registerPath({
  method: "get",
  path: "/v1/workspaces",
  operationId: "listWorkspaces",
  summary: "List workspaces",
  description: "Lists workspaces available to the authenticated user.",
  tags: ["Workspaces"],
  security: bearerSecurity,
  responses: {
    200: {
      description: "The user's workspaces.",
      content: jsonContent(workspaceListResponse),
    },
    401: { description: "Missing or invalid bearer token." },
  },
});

registry.registerPath({
  method: "post",
  path: "/v1/workspaces",
  operationId: "createWorkspace",
  summary: "Create a workspace",
  description: "Creates a workspace owned by the authenticated user.",
  tags: ["Workspaces"],
  security: bearerSecurity,
  request: {
    body: {
      description: "Workspace name; omitted names use the API default.",
      content: {
        "application/json": {
          schema: z.object({ name: z.string().max(120).optional() }),
        },
      },
    },
  },
  responses: {
    201: {
      description: "Workspace created.",
      content: jsonContent(workspaceCreatedResponse),
    },
    401: { description: "Missing or invalid bearer token." },
  },
});

registry.registerPath({
  method: "get",
  path: "/v1/workspaces/{workspaceId}/ideas",
  operationId: "listIdeas",
  summary: "List workspace ideas",
  description: "Lists ideas in a workspace the authenticated user belongs to.",
  tags: ["Ideas"],
  security: bearerSecurity,
  request: { params: workspaceParams },
  responses: {
    200: {
      description: "The workspace's ideas.",
      content: jsonContent(ideaListResponse),
    },
    401: { description: "Missing or invalid bearer token." },
    403: { description: "The user is not a workspace member." },
  },
});

registry.registerPath({
  method: "get",
  path: "/v1/workspaces/{workspaceId}/ideas/{ideaId}",
  operationId: "getIdea",
  summary: "Get a workspace idea",
  description: "Returns an idea from the specified workspace.",
  tags: ["Ideas"],
  security: bearerSecurity,
  request: { params: ideaParams },
  responses: {
    200: {
      description: "The requested idea.",
      content: jsonContent(ideaResponse),
    },
    401: { description: "Missing or invalid bearer token." },
    403: { description: "The user is not a workspace member." },
    404: { description: "The idea does not exist in this workspace." },
  },
});

registry.registerPath({
  method: "post",
  path: "/v1/workspaces/{workspaceId}/ideas",
  operationId: "createIdea",
  summary: "Create a workspace idea",
  description: "Creates an idea using the shared CreateIdea contract.",
  tags: ["Ideas"],
  security: bearerSecurity,
  request: {
    params: workspaceParams,
    body: {
      required: true,
      content: { "application/json": { schema: createIdeaSchema } },
    },
  },
  responses: {
    201: {
      description: "Idea created.",
      content: jsonContent(ideaResponse),
    },
    401: { description: "Missing or invalid bearer token." },
    403: { description: "The user is not a workspace member." },
    422: { description: "The request body failed validation." },
  },
});

registry.registerPath({
  method: "get",
  path: "/v1/workspaces/{workspaceId}/ideas/{ideaId}/research/runs",
  operationId: "listResearchRuns",
  summary: "List research runs",
  description: "Returns all research runs queued or completed for an idea.",
  tags: ["Research"],
  security: bearerSecurity,
  request: { params: ideaParams },
  responses: {
    200: {
      description: "List of research runs.",
      content: jsonContent(researchRunListResponse),
    },
    401: { description: "Missing or invalid bearer token." },
    403: { description: "The user is not a workspace member." },
  },
});

registry.registerPath({
  method: "post",
  path: "/v1/workspaces/{workspaceId}/ideas/{ideaId}/research/runs",
  operationId: "startResearchRun",
  summary: "Start a research run",
  description: "Queues a research run for an idea in the workspace.",
  tags: ["Research"],
  security: bearerSecurity,
  request: {
    params: ideaParams,
    body: {
      required: true,
      content: { "application/json": { schema: startResearchRunSchema } },
    },
  },
  responses: {
    202: {
      description: "Research run accepted.",
      content: jsonContent(researchRunResponse),
    },
    401: { description: "Missing or invalid bearer token." },
    403: { description: "The user is not a workspace member." },
    409: { description: "The idea has no research brief yet." },
    422: { description: "The request body failed validation." },
  },
});

registry.registerPath({
  method: "get",
  path: "/v1/workspaces/{workspaceId}/ideas/{ideaId}/research/runs/{runId}",
  operationId: "getResearchRun",
  summary: "Get research run details",
  description:
    "Returns the details and lifecycle state of a specific research run.",
  tags: ["Research"],
  security: bearerSecurity,
  request: { params: runParams },
  responses: {
    200: {
      description: "Research run details.",
      content: jsonContent(researchRunResponse),
    },
    401: { description: "Missing or invalid bearer token." },
    403: { description: "The user is not a workspace member." },
    404: { description: "The research run was not found." },
  },
});

registry.registerPath({
  method: "post",
  path: "/v1/workspaces/{workspaceId}/ideas/{ideaId}/research/runs/{runId}/cancel",
  operationId: "cancelResearchRun",
  summary: "Cancel a research run",
  description: "Cancels an in-progress or queued research run.",
  tags: ["Research"],
  security: bearerSecurity,
  request: { params: runParams },
  responses: {
    200: {
      description: "Research run cancelled.",
      content: jsonContent(researchRunResponse),
    },
    401: { description: "Missing or invalid bearer token." },
    403: { description: "The user is not a workspace member." },
    404: { description: "The research run was not found." },
    409: {
      description:
        "The research run is already completed or cannot be cancelled.",
    },
  },
});

registry.registerPath({
  method: "get",
  path: "/v1/workspaces/{workspaceId}/ideas/{ideaId}/research/runs/{runId}/events",
  operationId: "streamResearchRunEvents",
  summary: "Stream research run events",
  description:
    "Streams Server-Sent Events. Each data frame contains a RunEvent contract value; keep-alive comment frames may also be sent.",
  tags: ["Research"],
  security: bearerSecurity,
  request: { params: runParams },
  responses: {
    200: {
      description: "Server-Sent Event stream for the research run.",
      content: {
        "text/event-stream": {
          schema: z.string().openapi({
            description:
              "SSE wire stream. Each data frame contains JSON matching the RunEvent schema at #/components/schemas/RunEvent; keep-alive frames are comments.",
            example: 'data: {"type":"stage.started","stage":"scoping"}\n\n',
          }),
        },
      },
    },
    401: { description: "Missing or invalid bearer token." },
    403: { description: "The user is not a workspace member." },
  },
});

registry.registerPath({
  method: "get",
  path: "/v1/workspaces/{workspaceId}/ideas/{ideaId}/interview",
  operationId: "getInterviewState",
  summary: "Get adaptive interview state",
  description:
    "Returns the current turns, resolved variables, and brief preview for the idea.",
  tags: ["Interview"],
  security: bearerSecurity,
  request: { params: ideaParams },
  responses: {
    200: {
      description: "Current interview state.",
      content: jsonContent(interviewStateResponse),
    },
    401: { description: "Missing or invalid bearer token." },
    403: { description: "The user is not a workspace member." },
    404: { description: "The idea does not exist in this workspace." },
  },
});

registry.registerPath({
  method: "post",
  path: "/v1/workspaces/{workspaceId}/ideas/{ideaId}/interview/turns",
  operationId: "postInterviewTurn",
  summary: "Submit an interview turn",
  description:
    "Submits founder input, proxies to adaptive AI reasoning, and persists both turns.",
  tags: ["Interview"],
  security: bearerSecurity,
  request: {
    params: ideaParams,
    body: {
      required: true,
      content: { "application/json": { schema: postInterviewTurnBodySchema } },
    },
  },
  responses: {
    201: {
      description:
        "Interview turn processed and assistant response generated.",
      content: jsonContent(postInterviewTurnDataResponse),
    },
    401: { description: "Missing or invalid bearer token." },
    403: { description: "The user is not a workspace member." },
    404: { description: "The idea does not exist in this workspace." },
    422: { description: "The request body failed validation." },
  },
});

registry.registerPath({
  method: "post",
  path: "/v1/workspaces/{workspaceId}/ideas/{ideaId}/interview/finalize",
  operationId: "finalizeInterviewBrief",
  summary: "Finalize research brief",
  description:
    "Confirms and finalizes the interview into an incremented, versioned research brief row.",
  tags: ["Interview"],
  security: bearerSecurity,
  request: {
    params: ideaParams,
    body: {
      required: false,
      content: {
        "application/json": { schema: finalizeInterviewBriefBodySchema },
      },
    },
  },
  responses: {
    201: {
      description: "Versioned research brief successfully created.",
      content: jsonContent(researchBriefResponse),
    },
    401: { description: "Missing or invalid bearer token." },
    403: { description: "The user is not a workspace member." },
    404: { description: "The idea does not exist in this workspace." },
    422: { description: "The request body failed validation." },
  },
});

registry.registerPath({
  method: "get",
  path: "/v1/workspaces/{workspaceId}/ideas/{ideaId}/interview/brief",
  operationId: "getLatestInterviewBrief",
  summary: "Get latest research brief",
  description: "Returns the latest versioned research brief for the idea.",
  tags: ["Interview"],
  security: bearerSecurity,
  request: { params: ideaParams },
  responses: {
    200: {
      description: "The latest research brief.",
      content: jsonContent(researchBriefResponse),
    },
    401: { description: "Missing or invalid bearer token." },
    403: { description: "The user is not a workspace member." },
    404: { description: "No research brief exists for this idea." },
  },
});

const workspaceUsageResponse = z.object({ data: workspaceUsageSchema });

registry.registerPath({
  method: "get",
  path: "/v1/workspaces/{workspaceId}/billing/usage",
  operationId: "getWorkspaceBillingUsage",
  summary: "Get workspace plan limits and usage",
  description:
    "Returns current subscription plan, allowed research depths, monthly runs limit, and usage counts.",
  tags: ["Billing"],
  security: bearerSecurity,
  request: { params: workspaceParams },
  responses: {
    200: {
      description: "Workspace usage and plan limits details.",
      content: jsonContent(workspaceUsageResponse),
    },
    401: { description: "Missing or invalid bearer token." },
    403: { description: "The user is not a workspace member." },
    404: { description: "Workspace not found." },
  },
});

registry.registerPath({
  method: "get",
  path: "/v1/workspaces/{workspaceId}/ideas/{ideaId}/competitors",
  operationId: "listCompetitors",
  summary: "List competitors for an idea",
  description:
    "Returns competitors mapped across the five strategic competitor classes, optionally filtered by class.",
  tags: ["Competitors"],
  security: bearerSecurity,
  request: {
    params: ideaParams,
    query: z.object({ kind: competitorClassSchema.optional() }),
  },
  responses: {
    200: {
      description: "List of competitors.",
      content: jsonContent(competitorListResponse),
    },
    401: { description: "Missing or invalid bearer token." },
    403: { description: "The user is not a workspace member." },
    404: { description: "The idea does not exist in this workspace." },
    422: { description: "Invalid query parameter." },
  },
});

registry.registerPath({
  method: "get",
  path: "/v1/workspaces/{workspaceId}/ideas/{ideaId}/competitors/{competitorId}",
  operationId: "getCompetitor",
  summary: "Get competitor details with linked claims",
  description:
    "Returns a competitor profile along with its linked evidence-backed claims.",
  tags: ["Competitors"],
  security: bearerSecurity,
  request: { params: competitorParams },
  responses: {
    200: {
      description: "Competitor detail with linked claims.",
      content: jsonContent(competitorDetailResponse),
    },
    401: { description: "Missing or invalid bearer token." },
    403: { description: "The user is not a workspace member." },
    404: { description: "The idea or competitor was not found." },
  },
});

registry.registerPath({
  method: "get",
  path: "/v1/workspaces/{workspaceId}/ideas/{ideaId}/customers",
  operationId: "listCustomerSegments",
  summary: "List customer segments for an idea",
  description: "Returns customer segments and ICP profiles for the idea.",
  tags: ["Customers"],
  security: bearerSecurity,
  request: { params: ideaParams },
  responses: {
    200: {
      description: "List of customer segments.",
      content: jsonContent(customerSegmentListResponse),
    },
    401: { description: "Missing or invalid bearer token." },
    403: { description: "The user is not a workspace member." },
    404: { description: "The idea does not exist in this workspace." },
  },
});

registry.registerPath({
  method: "get",
  path: "/v1/workspaces/{workspaceId}/ideas/{ideaId}/customers/{segmentId}",
  operationId: "getCustomerSegment",
  summary: "Get customer segment details with linked claims",
  description:
    "Returns a customer segment profile along with its linked evidence-backed claims.",
  tags: ["Customers"],
  security: bearerSecurity,
  request: { params: segmentParams },
  responses: {
    200: {
      description: "Customer segment detail with linked claims.",
      content: jsonContent(customerSegmentDetailResponse),
    },
    401: { description: "Missing or invalid bearer token." },
    403: { description: "The user is not a workspace member." },
    404: { description: "The idea or customer segment was not found." },
  },
});

registry.registerPath({
  method: "get",
  path: "/v1/workspaces/{workspaceId}/ideas/{ideaId}/signals",
  operationId: "listSignals",
  summary: "List demand and market signals for an idea",
  description:
    "Returns observed demand and trend signals for the idea, optionally filtered by signalType or strength.",
  tags: ["Signals"],
  security: bearerSecurity,
  request: {
    params: ideaParams,
    query: z.object({
      signalType: signalTypeSchema.optional(),
      strength: signalStrengthSchema.optional(),
    }),
  },
  responses: {
    200: {
      description: "List of signals.",
      content: jsonContent(signalListResponse),
    },
    401: { description: "Missing or invalid bearer token." },
    403: { description: "The user is not a workspace member." },
    404: { description: "The idea does not exist in this workspace." },
    422: { description: "Invalid query parameter." },
  },
});

registry.registerPath({
  method: "get",
  path: "/v1/workspaces/{workspaceId}/ideas/{ideaId}/signals/{signalId}",
  operationId: "getSignal",
  summary: "Get signal details with linked claims",
  description:
    "Returns a signal record along with its linked evidence-backed claims.",
  tags: ["Signals"],
  security: bearerSecurity,
  request: { params: signalParams },
  responses: {
    200: {
      description: "Signal detail with linked claims.",
      content: jsonContent(signalDetailResponse),
    },
    401: { description: "Missing or invalid bearer token." },
    403: { description: "The user is not a workspace member." },
    404: { description: "The idea or signal was not found." },
  },
});

registry.registerPath({
  method: "get",
  path: "/v1/workspaces/{workspaceId}/ideas/{ideaId}/reports",
  operationId: "listReports",
  summary: "List reports for an idea",
  description:
    "Returns saved reports for the specified idea, newest first.",
  tags: ["Reports"],
  security: bearerSecurity,
  request: { params: ideaParams },
  responses: {
    200: {
      description: "Saved reports for this idea.",
      content: jsonContent(reportListResponse),
    },
    401: { description: "Missing or invalid bearer token." },
    403: { description: "The user is not a workspace member." },
    404: { description: "The idea does not exist in this workspace." },
  },
});

registry.registerPath({
  method: "post",
  path: "/v1/workspaces/{workspaceId}/ideas/{ideaId}/reports",
  operationId: "generateQuickBriefReport",
  summary: "Generate a quick_brief report from the latest valid research run",
  description:
    "Builds and stores a structured quick_brief report from the latest completed research run for the idea. Returns the existing report idempotently unless force=true.",
  tags: ["Reports"],
  security: bearerSecurity,
  request: {
    params: ideaParams,
    body: {
      required: false,
      content: { "application/json": { schema: createReportBodySchema } },
    },
  },
  responses: {
    200: {
      description: "Existing quick_brief returned idempotently.",
      content: jsonContent(reportResponse),
    },
    201: {
      description: "New quick_brief report created.",
      content: jsonContent(reportResponse),
    },
    401: { description: "Missing or invalid bearer token." },
    403: { description: "Insufficient workspace permissions." },
    404: { description: "The idea does not exist in this workspace." },
    409: {
      description:
        "No completed research run exists yet for this idea.",
    },
    422: { description: "The request body failed validation." },
  },
});

registry.registerPath({
  method: "get",
  path: "/v1/workspaces/{workspaceId}/ideas/{ideaId}/reports/{reportId}",
  operationId: "getReport",
  summary: "Get a report by ID",
  description: "Returns a single persisted report scoped to the workspace and idea.",
  tags: ["Reports"],
  security: bearerSecurity,
  request: { params: reportParams },
  responses: {
    200: {
      description: "The requested report.",
      content: jsonContent(reportResponse),
    },
    401: { description: "Missing or invalid bearer token." },
    403: { description: "The user is not a workspace member." },
    404: { description: "The idea or report was not found." },
  },
});

registry.registerPath({
  method: "get",
  path: "/v1/workspaces/{workspaceId}/ideas/{ideaId}/reports/{reportId}/pdf",
  operationId: "downloadReportPdf",
  summary: "Download report as PDF",
  description:
    "Renders the structured quick_brief report to PDF using Playwright and returns the PDF binary.",
  tags: ["Reports"],
  security: bearerSecurity,
  request: { params: reportParams },
  responses: {
    200: {
      description: "Playwright-rendered PDF document.",
      content: {
        "application/pdf": {
          schema: z.string().openapi({ format: "binary" }),
        },
      },
    },
    401: { description: "Missing or invalid bearer token." },
    403: { description: "The user is not a workspace member." },
    404: { description: "The idea or report was not found." },
    422: { description: "Report kind or structure does not support PDF export." },
  },
});

const genericObjectResponse = z.object({ data: z.record(z.string(), z.unknown()) });
const genericArrayResponse = z.object({
  data: z.array(z.record(z.string(), z.unknown())),
});

registry.registerPath({
  method: "get",
  path: "/v1/workspaces/{workspaceId}/ideas/{ideaId}/evidence/claims",
  operationId: "listEvidenceClaims",
  summary: "List claims for an idea",
  description: "Returns claims for the idea, optionally filtered by module and status.",
  tags: ["Evidence"],
  security: bearerSecurity,
  request: {
    params: ideaParams,
    query: z.object({
      module: z.enum(["market", "customer", "competitive", "demand", "pricing", "gtm"]).optional(),
      status: ClaimStatus.optional(),
    }),
  },
  responses: {
    200: { description: "List of claims.", content: jsonContent(genericArrayResponse) },
    401: { description: "Missing or invalid bearer token." },
    403: { description: "The user is not a workspace member." },
    404: { description: "Idea not found." },
  },
});

registry.registerPath({
  method: "get",
  path: "/v1/workspaces/{workspaceId}/ideas/{ideaId}/evidence/claims/{claimId}",
  operationId: "getEvidenceClaimDetail",
  summary: "Get claim detail with verbatim evidence and contradictions",
  description: "Returns claim details including linked evidence quotes, source metadata, and contradictions.",
  tags: ["Evidence"],
  security: bearerSecurity,
  request: { params: claimParams },
  responses: {
    200: { description: "Claim detail.", content: jsonContent(genericObjectResponse) },
    401: { description: "Missing or invalid bearer token." },
    403: { description: "The user is not a workspace member." },
    404: { description: "Idea or claim not found." },
  },
});

registry.registerPath({
  method: "get",
  path: "/v1/workspaces/{workspaceId}/ideas/{ideaId}/evidence/sources",
  operationId: "listEvidenceSources",
  summary: "List sources cited for an idea",
  description: "Returns sources linked to research runs for the idea.",
  tags: ["Evidence"],
  security: bearerSecurity,
  request: { params: ideaParams },
  responses: {
    200: { description: "List of sources.", content: jsonContent(genericArrayResponse) },
    401: { description: "Missing or invalid bearer token." },
    403: { description: "The user is not a workspace member." },
    404: { description: "Idea not found." },
  },
});

registry.registerPath({
  method: "get",
  path: "/v1/workspaces/{workspaceId}/ideas/{ideaId}/scorecard",
  operationId: "getScorecard",
  summary: "Get latest opportunity scorecard and history",
  description: "Returns the latest computed opportunity score with evidence coverage and historical scores.",
  tags: ["Scorecard"],
  security: bearerSecurity,
  request: { params: ideaParams },
  responses: {
    200: { description: "Scorecard data.", content: jsonContent(genericObjectResponse) },
    401: { description: "Missing or invalid bearer token." },
    403: { description: "The user is not a workspace member." },
    404: { description: "Idea not found." },
  },
});

registry.registerPath({
  method: "post",
  path: "/v1/workspaces/{workspaceId}/ideas/{ideaId}/scorecard/compute",
  operationId: "computeScorecard",
  summary: "Compute and persist opportunity score from score_proposal insights",
  description: "Computes deterministic opportunity score using @fi/scoring per ADR-0007 and persists opportunity_scores.",
  tags: ["Scorecard"],
  security: bearerSecurity,
  request: {
    params: ideaParams,
    body: {
      required: false,
      content: jsonContent(z.object({ runId: z.string().uuid().optional() })),
    },
  },
  responses: {
    201: { description: "Score computed and persisted.", content: jsonContent(genericObjectResponse) },
    401: { description: "Missing or invalid bearer token." },
    403: { description: "Insufficient workspace permissions." },
    404: { description: "Idea not found." },
    409: { description: "No score_proposal insights exist." },
  },
});

registry.registerPath({
  method: "get",
  path: "/v1/workspaces/{workspaceId}/ideas/{ideaId}/overview",
  operationId: "getIdeaOverview",
  summary: "Get Intelligence Home overview aggregate",
  description: "Returns latest run state, scorecard summary, claim counts by status, open assumptions count, and top risks.",
  tags: ["Scorecard"],
  security: bearerSecurity,
  request: { params: ideaParams },
  responses: {
    200: { description: "Overview aggregate.", content: jsonContent(genericObjectResponse) },
    401: { description: "Missing or invalid bearer token." },
    403: { description: "The user is not a workspace member." },
    404: { description: "Idea not found." },
  },
});

registry.registerPath({
  method: "get",
  path: "/v1/workspaces/{workspaceId}/ideas/{ideaId}/assumptions",
  operationId: "listAssumptions",
  summary: "List assumptions for an idea",
  description: "Returns all tracked assumptions for the idea.",
  tags: ["Decisions"],
  security: bearerSecurity,
  request: { params: ideaParams },
  responses: {
    200: { description: "List of assumptions.", content: jsonContent(genericArrayResponse) },
    401: { description: "Missing or invalid bearer token." },
    403: { description: "The user is not a workspace member." },
    404: { description: "Idea not found." },
  },
});

registry.registerPath({
  method: "post",
  path: "/v1/workspaces/{workspaceId}/ideas/{ideaId}/assumptions",
  operationId: "createAssumption",
  summary: "Create an assumption",
  description: "Creates a new assumption linked to optional claims.",
  tags: ["Decisions"],
  security: bearerSecurity,
  request: {
    params: ideaParams,
    body: {
      required: true,
      content: jsonContent(z.object({
        type: z.string(),
        statement: z.string(),
        importance: z.string().optional(),
        linkedClaimIds: z.array(z.string().uuid()).optional(),
      })),
    },
  },
  responses: {
    201: { description: "Created assumption.", content: jsonContent(genericObjectResponse) },
    401: { description: "Missing or invalid bearer token." },
    403: { description: "Insufficient workspace permissions." },
    404: { description: "Idea not found." },
  },
});

registry.registerPath({
  method: "patch",
  path: "/v1/workspaces/{workspaceId}/ideas/{ideaId}/assumptions/{assumptionId}",
  operationId: "updateAssumption",
  summary: "Update an assumption",
  description: "Updates assumption status, statement, importance, or linked claims.",
  tags: ["Decisions"],
  security: bearerSecurity,
  request: {
    params: assumptionParams,
    body: {
      required: true,
      content: jsonContent(z.object({
        statement: z.string().optional(),
        importance: z.string().optional(),
        status: z.string().optional(),
        linkedClaimIds: z.array(z.string().uuid()).optional(),
      })),
    },
  },
  responses: {
    200: { description: "Updated assumption.", content: jsonContent(genericObjectResponse) },
    401: { description: "Missing or invalid bearer token." },
    403: { description: "Insufficient workspace permissions." },
    404: { description: "Idea or assumption not found." },
  },
});

registry.registerPath({
  method: "get",
  path: "/v1/workspaces/{workspaceId}/ideas/{ideaId}/experiments",
  operationId: "listExperiments",
  summary: "List ranked experiments for an idea",
  description: "Returns experiments ranked by priority score via @fi/scoring.",
  tags: ["Decisions"],
  security: bearerSecurity,
  request: { params: ideaParams },
  responses: {
    200: { description: "Ranked experiments.", content: jsonContent(genericArrayResponse) },
    401: { description: "Missing or invalid bearer token." },
    403: { description: "The user is not a workspace member." },
    404: { description: "Idea not found." },
  },
});

registry.registerPath({
  method: "post",
  path: "/v1/workspaces/{workspaceId}/ideas/{ideaId}/experiments",
  operationId: "createExperiment",
  summary: "Create an experiment",
  description: "Creates an experiment and computes its priority score.",
  tags: ["Decisions"],
  security: bearerSecurity,
  request: {
    params: ideaParams,
    body: {
      required: true,
      content: jsonContent(z.object({
        assumptionId: z.string().uuid().optional(),
        method: z.string(),
        hypothesis: z.string(),
        expectedLearning: z.number().optional(),
        decisionImpact: z.number().optional(),
        costTime: z.number().optional(),
      })),
    },
  },
  responses: {
    201: { description: "Created experiment.", content: jsonContent(genericObjectResponse) },
    401: { description: "Missing or invalid bearer token." },
    403: { description: "Insufficient workspace permissions." },
    404: { description: "Idea not found." },
  },
});

registry.registerPath({
  method: "patch",
  path: "/v1/workspaces/{workspaceId}/ideas/{ideaId}/experiments/{experimentId}",
  operationId: "updateExperiment",
  summary: "Update an experiment",
  description: "Updates experiment status or result.",
  tags: ["Decisions"],
  security: bearerSecurity,
  request: {
    params: experimentParams,
    body: {
      required: true,
      content: jsonContent(z.object({ status: z.string().optional(), result: z.string().optional() })),
    },
  },
  responses: {
    200: { description: "Updated experiment.", content: jsonContent(genericObjectResponse) },
    401: { description: "Missing or invalid bearer token." },
    403: { description: "Insufficient workspace permissions." },
    404: { description: "Idea or experiment not found." },
  },
});

registry.registerPath({
  method: "get",
  path: "/v1/workspaces/{workspaceId}/ideas/{ideaId}/decisions",
  operationId: "listDecisions",
  summary: "List decisions with trace chain",
  description: "Returns decisions along with linked recommendation, assumptions, and cited claims.",
  tags: ["Decisions"],
  security: bearerSecurity,
  request: { params: ideaParams },
  responses: {
    200: { description: "Decisions with trace chain.", content: jsonContent(genericArrayResponse) },
    401: { description: "Missing or invalid bearer token." },
    403: { description: "The user is not a workspace member." },
    404: { description: "Idea not found." },
  },
});

registry.registerPath({
  method: "post",
  path: "/v1/workspaces/{workspaceId}/ideas/{ideaId}/decisions",
  operationId: "createDecision",
  summary: "Record a founder decision",
  description: "Creates a decision linked to recommendation, claims, and assumptions.",
  tags: ["Decisions"],
  security: bearerSecurity,
  request: {
    params: ideaParams,
    body: {
      required: true,
      content: jsonContent(z.object({
        recommendationId: z.string().uuid().optional(),
        choice: z.string(),
        rationale: z.string().optional(),
        linkedAssumptionIds: z.array(z.string().uuid()).optional(),
        citedClaimIds: z.array(z.string().uuid()).optional(),
      })),
    },
  },
  responses: {
    201: { description: "Created decision.", content: jsonContent(genericObjectResponse) },
    401: { description: "Missing or invalid bearer token." },
    403: { description: "Insufficient workspace permissions." },
    404: { description: "Idea not found." },
  },
});

registry.registerPath({
  method: "get",
  path: "/v1/workspaces/{workspaceId}/ideas/{ideaId}/radar/watch-items",
  operationId: "listWatchItems",
  summary: "List watch items and competitor suggestions",
  description: "Returns configured watch items and default watch suggestions from competitors.",
  tags: ["Radar"],
  security: bearerSecurity,
  request: { params: ideaParams },
  responses: {
    200: { description: "Watch items and suggestions.", content: jsonContent(genericObjectResponse) },
    401: { description: "Missing or invalid bearer token." },
    403: { description: "The user is not a workspace member." },
    404: { description: "Idea not found." },
  },
});

registry.registerPath({
  method: "post",
  path: "/v1/workspaces/{workspaceId}/ideas/{ideaId}/radar/watch-items",
  operationId: "createWatchItem",
  summary: "Create a watch item",
  description: "Adds a new watch item for an idea.",
  tags: ["Radar"],
  security: bearerSecurity,
  request: {
    params: ideaParams,
    body: {
      required: true,
      content: jsonContent(z.object({
        kind: z.string(),
        target: z.string(),
        frequencyHours: z.number().int().optional(),
      })),
    },
  },
  responses: {
    201: { description: "Created watch item.", content: jsonContent(genericObjectResponse) },
    401: { description: "Missing or invalid bearer token." },
    403: { description: "Insufficient workspace permissions." },
    404: { description: "Idea not found." },
  },
});

registry.registerPath({
  method: "delete",
  path: "/v1/workspaces/{workspaceId}/ideas/{ideaId}/radar/watch-items/{watchItemId}",
  operationId: "deleteWatchItem",
  summary: "Delete a watch item",
  description: "Removes a watch item from an idea.",
  tags: ["Radar"],
  security: bearerSecurity,
  request: { params: watchItemParams },
  responses: {
    204: { description: "Watch item deleted." },
    401: { description: "Missing or invalid bearer token." },
    403: { description: "Insufficient workspace permissions." },
    404: { description: "Idea or watch item not found." },
  },
});

registry.registerPath({
  method: "get",
  path: "/v1/workspaces/{workspaceId}/ideas/{ideaId}/radar/alerts",
  operationId: "listRadarAlerts",
  summary: "List radar alerts",
  description: "Returns radar alerts for an idea.",
  tags: ["Radar"],
  security: bearerSecurity,
  request: { params: ideaParams },
  responses: {
    200: { description: "List of alerts.", content: jsonContent(genericArrayResponse) },
    401: { description: "Missing or invalid bearer token." },
    403: { description: "The user is not a workspace member." },
    404: { description: "Idea not found." },
  },
});

registry.registerPath({
  method: "post",
  path: "/v1/workspaces/{workspaceId}/ideas/{ideaId}/radar/alerts/{alertId}/read",
  operationId: "markRadarAlertRead",
  summary: "Mark radar alert as read",
  description: "Marks a radar alert as read.",
  tags: ["Radar"],
  security: bearerSecurity,
  request: { params: alertParams },
  responses: {
    200: { description: "Updated alert.", content: jsonContent(genericObjectResponse) },
    401: { description: "Missing or invalid bearer token." },
    403: { description: "Insufficient workspace permissions." },
    404: { description: "Idea or alert not found." },
  },
});

registry.registerPath({
  method: "get",
  path: "/v1/workspaces/{workspaceId}/notifications",
  operationId: "listNotifications",
  summary: "List workspace notifications",
  description: "Returns notifications and unread count for the authenticated user in the workspace.",
  tags: ["Notifications"],
  security: bearerSecurity,
  request: { params: workspaceParams },
  responses: {
    200: { description: "Notifications list and unreadCount.", content: jsonContent(genericObjectResponse) },
    401: { description: "Missing or invalid bearer token." },
    403: { description: "The user is not a workspace member." },
  },
});

registry.registerPath({
  method: "post",
  path: "/v1/workspaces/{workspaceId}/notifications/read-all",
  operationId: "markAllNotificationsRead",
  summary: "Mark all notifications as read",
  description: "Marks all unread notifications in the workspace as read for the current user.",
  tags: ["Notifications"],
  security: bearerSecurity,
  request: { params: workspaceParams },
  responses: {
    200: { description: "Updated count.", content: jsonContent(genericObjectResponse) },
    401: { description: "Missing or invalid bearer token." },
    403: { description: "The user is not a workspace member." },
  },
});

registry.registerPath({
  method: "post",
  path: "/v1/workspaces/{workspaceId}/notifications/{notificationId}/read",
  operationId: "markNotificationRead",
  summary: "Mark a notification as read",
  description: "Marks a single notification as read.",
  tags: ["Notifications"],
  security: bearerSecurity,
  request: { params: notificationParams },
  responses: {
    200: { description: "Updated notification.", content: jsonContent(genericObjectResponse) },
    401: { description: "Missing or invalid bearer token." },
    403: { description: "The user is not a workspace member." },
    404: { description: "Notification not found." },
  },
});

export const openApiDocument = new OpenApiGeneratorV31(
  registry.definitions,
).generateDocument({
  openapi: "3.1.0",
  info: {
    title: "Founder Intelligence API",
    version: "0.1.0",
    description:
      "API for founder workspaces, ideas, and research runs. Bearer authentication is required for /v1 endpoints except for the public documentation UI.",
  },
});