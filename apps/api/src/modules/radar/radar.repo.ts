import type { Alert, WatchItem } from "@fi/contracts";
import { withWorkspace } from "../../lib/db.js";
import { toIsoString } from "../../lib/claims.js";
import { HttpError } from "../../middleware/errorHandler.js";

export interface WatchSuggestion {
  kind: "competitor";
  target: string;
  competitorId: string;
}

type WatchRow = {
  id: string;
  idea_id: string;
  kind: WatchItem["kind"];
  target: string;
  frequency_hours: number;
  last_checked_at: Date | string | null;
  created_at: Date | string;
};

type AlertRow = {
  id: string;
  idea_id: string;
  watch_item_id: string | null;
  what_changed: string;
  why_it_matters: string;
  suggested_action: string;
  cited_claim_ids: string[] | null;
  severity: Alert["severity"];
  created_at: Date | string;
  read_at: Date | string | null;
};

function mapWatch(r: WatchRow): WatchItem {
  return {
    id: r.id,
    ideaId: r.idea_id,
    kind: r.kind,
    target: r.target,
    frequencyHours: r.frequency_hours,
    lastCheckedAt: r.last_checked_at ? toIsoString(r.last_checked_at) : undefined,
    createdAt: toIsoString(r.created_at),
  };
}

function mapAlert(r: AlertRow): Alert {
  return {
    id: r.id,
    ideaId: r.idea_id,
    watchItemId: r.watch_item_id ?? undefined,
    whatChanged: r.what_changed,
    whyItMatters: r.why_it_matters,
    suggestedAction: r.suggested_action,
    citedClaimIds: r.cited_claim_ids ?? [],
    severity: r.severity,
    createdAt: toIsoString(r.created_at),
    readAt: r.read_at ? toIsoString(r.read_at) : undefined,
  };
}

export const radarRepo = {
  listWatchItems(
    workspaceId: string,
    ideaId: string,
  ): Promise<{ items: WatchItem[]; suggestions: WatchSuggestion[] }> {
    return withWorkspace(workspaceId, async (c) => {
      const { rows: ideaRows } = await c.query(
        "SELECT id FROM ideas WHERE workspace_id = $1 AND id = $2",
        [workspaceId, ideaId],
      );
      if (!ideaRows[0]) throw new HttpError(404, "idea_not_found", "Idea not found");

      const { rows: watchRows } = await c.query<WatchRow>(
        `SELECT id, idea_id, kind, target, frequency_hours, last_checked_at, created_at
         FROM watch_items
         WHERE idea_id = $1
         ORDER BY created_at DESC`,
        [ideaId],
      );

      const items = watchRows.map(mapWatch);
      const watchedTargets = new Set(
        items.map((w) => w.target.trim().toLowerCase()),
      );

      const { rows: compRows } = await c.query<{
        id: string;
        name: string;
        website: string | null;
      }>(
        `SELECT id, name, website
         FROM competitors
         WHERE workspace_id = $1 AND idea_id = $2
         ORDER BY created_at DESC
         LIMIT 10`,
        [workspaceId, ideaId],
      );

      const suggestions: WatchSuggestion[] = compRows
        .map((comp) => ({
          kind: "competitor" as const,
          target: comp.website || comp.name,
          competitorId: comp.id,
        }))
        .filter((s) => !watchedTargets.has(s.target.trim().toLowerCase()));

      return { items, suggestions };
    });
  },

  createWatchItem(
    workspaceId: string,
    ideaId: string,
    input: { kind: WatchItem["kind"]; target: string; frequencyHours: number },
  ): Promise<WatchItem> {
    return withWorkspace(workspaceId, async (c) => {
      const { rows: ideaRows } = await c.query(
        "SELECT id FROM ideas WHERE workspace_id = $1 AND id = $2",
        [workspaceId, ideaId],
      );
      if (!ideaRows[0]) throw new HttpError(404, "idea_not_found", "Idea not found");

      const { rows } = await c.query<WatchRow>(
        `INSERT INTO watch_items (idea_id, kind, target, frequency_hours)
         VALUES ($1, $2, $3, $4)
         RETURNING id, idea_id, kind, target, frequency_hours, last_checked_at, created_at`,
        [ideaId, input.kind, input.target, input.frequencyHours],
      );
      return mapWatch(rows[0]!);
    });
  },

  deleteWatchItem(
    workspaceId: string,
    ideaId: string,
    watchItemId: string,
  ): Promise<void> {
    return withWorkspace(workspaceId, async (c) => {
      const { rows: ideaRows } = await c.query(
        "SELECT id FROM ideas WHERE workspace_id = $1 AND id = $2",
        [workspaceId, ideaId],
      );
      if (!ideaRows[0]) throw new HttpError(404, "idea_not_found", "Idea not found");

      const res = await c.query(
        "DELETE FROM watch_items WHERE idea_id = $1 AND id = $2",
        [ideaId, watchItemId],
      );
      if (res.rowCount === 0) {
        throw new HttpError(404, "watch_item_not_found", "Watch item not found");
      }
    });
  },

  listAlerts(workspaceId: string, ideaId: string): Promise<Alert[]> {
    return withWorkspace(workspaceId, async (c) => {
      const { rows: ideaRows } = await c.query(
        "SELECT id FROM ideas WHERE workspace_id = $1 AND id = $2",
        [workspaceId, ideaId],
      );
      if (!ideaRows[0]) throw new HttpError(404, "idea_not_found", "Idea not found");

      const { rows } = await c.query<AlertRow>(
        `SELECT id, idea_id, watch_item_id, what_changed, why_it_matters,
                suggested_action, cited_claim_ids, severity, created_at, read_at
         FROM alerts
         WHERE idea_id = $1
         ORDER BY created_at DESC`,
        [ideaId],
      );
      return rows.map(mapAlert);
    });
  },

  markAlertRead(
    workspaceId: string,
    ideaId: string,
    alertId: string,
  ): Promise<Alert> {
    return withWorkspace(workspaceId, async (c) => {
      const { rows: ideaRows } = await c.query(
        "SELECT id FROM ideas WHERE workspace_id = $1 AND id = $2",
        [workspaceId, ideaId],
      );
      if (!ideaRows[0]) throw new HttpError(404, "idea_not_found", "Idea not found");

      const { rows } = await c.query<AlertRow>(
        `UPDATE alerts
         SET read_at = COALESCE(read_at, NOW())
         WHERE idea_id = $1 AND id = $2
         RETURNING id, idea_id, watch_item_id, what_changed, why_it_matters,
                   suggested_action, cited_claim_ids, severity, created_at, read_at`,
        [ideaId, alertId],
      );
      if (!rows[0]) {
        throw new HttpError(404, "alert_not_found", "Alert not found");
      }
      return mapAlert(rows[0]);
    });
  },
};
