import { Router } from "express";
import { requireWorkspace } from "../../middleware/auth.js";
import { scorecardRepo } from "./scorecard.repo.js";

export const overviewRouter = Router({ mergeParams: true });
overviewRouter.use(requireWorkspace);

overviewRouter.get("/", async (req, res) => {
  const { ideaId } = req.params as { ideaId: string };
  const data = await scorecardRepo.getOverview(req.workspaceId!, ideaId);
  res.json({ data });
});
