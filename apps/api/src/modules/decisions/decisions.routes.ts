import { Router } from "express";
import { requireRole, requireWorkspace } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { decisionsRepo } from "./decisions.repo.js";
import { createDecisionBody } from "./decisions.schema.js";

export const decisionsRouter = Router({ mergeParams: true });
decisionsRouter.use(requireWorkspace);

decisionsRouter.get("/", async (req, res) => {
  const { ideaId } = req.params as { ideaId: string };
  res.json({
    data: await decisionsRepo.listWithTrace(req.workspaceId!, ideaId),
  });
});

decisionsRouter.post(
  "/",
  requireRole("member"),
  validate({ body: createDecisionBody }),
  async (req, res) => {
    const { ideaId } = req.params as { ideaId: string };
    const created = await decisionsRepo.create(
      req.workspaceId!,
      ideaId,
      req.user!.id,
      req.body,
    );
    res.status(201).json({ data: created });
  },
);
