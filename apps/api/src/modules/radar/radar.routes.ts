import { Router } from "express";
import { requireRole, requireWorkspace } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { radarRepo } from "./radar.repo.js";
import { createWatchItemBody } from "./radar.schema.js";

export const radarRouter = Router({ mergeParams: true });
radarRouter.use(requireWorkspace);

radarRouter.get("/watch-items", async (req, res) => {
  const { ideaId } = req.params as { ideaId: string };
  res.json({
    data: await radarRepo.listWatchItems(req.workspaceId!, ideaId),
  });
});

radarRouter.post(
  "/watch-items",
  requireRole("member"),
  validate({ body: createWatchItemBody }),
  async (req, res) => {
    const { ideaId } = req.params as { ideaId: string };
    const created = await radarRepo.createWatchItem(
      req.workspaceId!,
      ideaId,
      req.body,
    );
    res.status(201).json({ data: created });
  },
);

radarRouter.delete(
  "/watch-items/:watchItemId",
  requireRole("member"),
  async (req, res) => {
    const { ideaId, watchItemId } = req.params as {
      ideaId: string;
      watchItemId: string;
    };
    await radarRepo.deleteWatchItem(req.workspaceId!, ideaId, watchItemId);
    res.status(204).send();
  },
);

radarRouter.get("/alerts", async (req, res) => {
  const { ideaId } = req.params as { ideaId: string };
  res.json({ data: await radarRepo.listAlerts(req.workspaceId!, ideaId) });
});

radarRouter.post(
  "/alerts/:alertId/read",
  requireRole("member"),
  async (req, res) => {
    const { ideaId, alertId } = req.params as {
      ideaId: string;
      alertId: string;
    };
    res.json({
      data: await radarRepo.markAlertRead(req.workspaceId!, ideaId, alertId),
    });
  },
);
