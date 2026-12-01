import { Router } from "express";
import { requireWorkspace } from "../../middleware/auth.js";
import { notificationsRepo } from "./notifications.repo.js";

export const notificationsRouter = Router({ mergeParams: true });
notificationsRouter.use(requireWorkspace);

notificationsRouter.get("/", async (req, res) => {
  res.json({
    data: await notificationsRepo.list(req.workspaceId!, req.user!.id),
  });
});

notificationsRouter.post("/read-all", async (req, res) => {
  res.json({
    data: await notificationsRepo.markAllRead(req.workspaceId!, req.user!.id),
  });
});

notificationsRouter.post("/:notificationId/read", async (req, res) => {
  const { notificationId } = req.params as { notificationId: string };
  res.json({
    data: await notificationsRepo.markRead(
      req.workspaceId!,
      req.user!.id,
      notificationId,
    ),
  });
});
