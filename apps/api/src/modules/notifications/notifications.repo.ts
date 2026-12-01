import { withWorkspace } from "../../lib/db.js";
import { toIsoString } from "../../lib/claims.js";
import { HttpError } from "../../middleware/errorHandler.js";

export interface NotificationItem {
  id: string;
  workspaceId: string;
  userId: string;
  kind: string;
  title: string;
  body: string;
  entityType: string | null;
  entityId: string | null;
  readAt: string | null;
  createdAt: string;
}

type NotificationRow = {
  id: string;
  workspace_id: string;
  user_id: string;
  kind: string;
  title: string;
  body: string;
  entity_type: string | null;
  entity_id: string | null;
  read_at: Date | string | null;
  created_at: Date | string;
};

function mapRow(r: NotificationRow): NotificationItem {
  return {
    id: r.id,
    workspaceId: r.workspace_id,
    userId: r.user_id,
    kind: r.kind,
    title: r.title,
    body: r.body,
    entityType: r.entity_type,
    entityId: r.entity_id,
    readAt: r.read_at ? toIsoString(r.read_at) : null,
    createdAt: toIsoString(r.created_at),
  };
}

export const notificationsRepo = {
  list(
    workspaceId: string,
    userId: string,
  ): Promise<{ items: NotificationItem[]; unreadCount: number }> {
    return withWorkspace(workspaceId, async (c) => {
      const { rows } = await c.query<NotificationRow>(
        `SELECT id, workspace_id, user_id, kind, title, body,
                entity_type, entity_id, read_at, created_at
         FROM notifications
         WHERE workspace_id = $1 AND user_id = $2
         ORDER BY created_at DESC
         LIMIT 50`,
        [workspaceId, userId],
      );
      const items = rows.map(mapRow);
      const unreadCount = items.filter((n) => n.readAt === null).length;
      return { items, unreadCount };
    });
  },

  markRead(
    workspaceId: string,
    userId: string,
    notificationId: string,
  ): Promise<NotificationItem> {
    return withWorkspace(workspaceId, async (c) => {
      const { rows } = await c.query<NotificationRow>(
        `UPDATE notifications
         SET read_at = COALESCE(read_at, NOW())
         WHERE workspace_id = $1 AND user_id = $2 AND id = $3
         RETURNING id, workspace_id, user_id, kind, title, body,
                   entity_type, entity_id, read_at, created_at`,
        [workspaceId, userId, notificationId],
      );
      if (!rows[0]) {
        throw new HttpError(
          404,
          "notification_not_found",
          "Notification not found",
        );
      }
      return mapRow(rows[0]);
    });
  },

  markAllRead(workspaceId: string, userId: string): Promise<{ updated: number }> {
    return withWorkspace(workspaceId, async (c) => {
      const res = await c.query(
        `UPDATE notifications
         SET read_at = NOW()
         WHERE workspace_id = $1 AND user_id = $2 AND read_at IS NULL`,
        [workspaceId, userId],
      );
      return { updated: res.rowCount ?? 0 };
    });
  },
};
