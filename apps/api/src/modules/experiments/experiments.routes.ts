import { Router } from "express";
import { requireRole, requireWorkspace } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { experimentsRepo } from "./experiments.repo.js";
import {
  createExperimentBody,
  updateExperimentBody,
} from "./experiments.schema.js";

export const experimentsRouter = Router({ mergeParams: true });
experimentsRouter.use(requireWorkspace);

experimentsRouter.get("/", async (req, res) => {
  const { ideaId } = req.params as { ideaId: string };
  res.json({ data: await experimentsRepo.listRanked(req.workspaceId!, ideaId) });
});

experimentsRouter.post(
  "/",
  requireRole("member"),
  validate({ body: createExperimentBody }),
  async (req, res) => {
    const { ideaId } = req.params as { ideaId: string };
    const created = await experimentsRepo.create(req.workspaceId!, ideaId, req.body);
    res.status(201).json({ data: created });
  },
);

experimentsRouter.patch(
  "/:experimentId",
  requireRole("member"),
  validate({ body: updateExperimentBody }),
  async (req, res) => {
    const { ideaId, experimentId } = req.params as {
      ideaId: string;
      experimentId: string;
    };
    const updated = await experimentsRepo.update(
      req.workspaceId!,
      ideaId,
      experimentId,
      req.body,
    );
    res.json({ data: updated });
  },
);
