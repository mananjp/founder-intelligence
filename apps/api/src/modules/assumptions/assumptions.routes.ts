import { Router } from "express";
import { requireRole, requireWorkspace } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { assumptionsRepo } from "./assumptions.repo.js";
import {
  createAssumptionBody,
  updateAssumptionBody,
} from "./assumptions.schema.js";

export const assumptionsRouter = Router({ mergeParams: true });
assumptionsRouter.use(requireWorkspace);

assumptionsRouter.get("/", async (req, res) => {
  const { ideaId } = req.params as { ideaId: string };
  res.json({ data: await assumptionsRepo.list(req.workspaceId!, ideaId) });
});

assumptionsRouter.post(
  "/",
  requireRole("member"),
  validate({ body: createAssumptionBody }),
  async (req, res) => {
    const { ideaId } = req.params as { ideaId: string };
    const created = await assumptionsRepo.create(req.workspaceId!, ideaId, req.body);
    res.status(201).json({ data: created });
  },
);

assumptionsRouter.patch(
  "/:assumptionId",
  requireRole("member"),
  validate({ body: updateAssumptionBody }),
  async (req, res) => {
    const { ideaId, assumptionId } = req.params as {
      ideaId: string;
      assumptionId: string;
    };
    const updated = await assumptionsRepo.update(
      req.workspaceId!,
      ideaId,
      assumptionId,
      req.body,
    );
    res.json({ data: updated });
  },
);
