import { Router } from "express";
import { requireRole, requireWorkspace } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { scorecardRepo } from "./scorecard.repo.js";
import { computeScorecardBody } from "./scorecard.schema.js";

export const scorecardRouter = Router({ mergeParams: true });
scorecardRouter.use(requireWorkspace);

scorecardRouter.get("/", async (req, res) => {
  const { ideaId } = req.params as { ideaId: string };
  const data = await scorecardRepo.getScorecard(req.workspaceId!, ideaId);
  res.json({ data });
});

scorecardRouter.post(
  "/compute",
  requireRole("member"),
  validate({ body: computeScorecardBody }),
  async (req, res) => {
    const { ideaId } = req.params as { ideaId: string };
    const body = (req.body ?? {}) as { runId?: string };
    const data = await scorecardRepo.computeAndPersist(
      req.workspaceId!,
      ideaId,
      body.runId,
    );
    res.status(201).json({ data });
  },
);
