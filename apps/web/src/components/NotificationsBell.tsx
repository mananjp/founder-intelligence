"use client";

import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "@/lib/apiClient";

export interface NotificationItem {
  id: string;
  kind: string;
  title: string;
  body: string;
  readAt: string | null;
  createdAt: string;
}

export function NotificationsBell({ workspaceId }: { workspaceId: string }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const load = useCallback(async () => {
    if (!workspaceId) return;
    try {
      const res = await apiFetch<{
        data: { items: NotificationItem[]; unreadCount: number };
      }>(`/v1/workspaces/${workspaceId}/notifications`);
      setItems(res.data.items);
      setUnreadCount(res.data.unreadCount);
    } catch {
      // Non-fatal in shell header
    }
  }, [workspaceId]);

  useEffect(() => {
    void load();
  }, [load]);

  const markRead = async (id: string) => {
    try {
      await apiFetch(`/v1/workspaces/${workspaceId}/notifications/${id}/read`, {
        method: "POST",
      });
      await load();
    } catch {
      // ignore
    }
  };

  const markAllRead = async () => {
    try {
      await apiFetch(`/v1/workspaces/${workspaceId}/notifications/read-all`, {
        method: "POST",
      });
      await load();
    } catch {
      // ignore
    }
  };

  return (
    <div style={{ position: "relative" }}>
      <button
        type="button"
        aria-label={`Notifications (${unreadCount} unread)`}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 6,
          padding: "6px 12px",
          borderRadius: "var(--fi-radius)",
          border: "1px solid var(--fi-border-strong)",
          background: "var(--fi-surface)",
          color: "var(--fi-text)",
          cursor: "pointer",
          fontSize: 13,
        }}
      >
        <span aria-hidden="true">🔔</span>
        <span>Alerts</span>
        {unreadCount > 0 && (
          <span
            style={{
              background: "var(--fi-accent)",
              color: "var(--fi-on-accent)",
              borderRadius: 999,
              padding: "1px 7px",
              fontSize: 11,
              fontWeight: 700,
            }}
          >
            {unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications list"
          style={{
            position: "absolute",
            right: 0,
            top: "calc(100% + 8px)",
            width: 320,
            maxHeight: 360,
            overflowY: "auto",
            background: "var(--fi-surface)",
            border: "1px solid var(--fi-border-strong)",
            borderRadius: "var(--fi-radius)",
            padding: 12,
            zIndex: 50,
            boxShadow: "0 12px 32px rgba(0,0,0,0.28)",
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: 8,
            }}
          >
            <strong style={{ fontSize: 13 }}>Notifications</strong>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                style={{
                  background: "transparent",
                  border: "none",
                  color: "var(--fi-accent-text)",
                  cursor: "pointer",
                  fontSize: 12,
                }}
              >
                Mark all read
              </button>
            )}
          </div>

          {items.length === 0 ? (
            <p style={{ margin: "8px 0", fontSize: 13, color: "var(--fi-muted)" }}>
              No notifications yet.
            </p>
          ) : (
            <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 8 }}>
              {items.map((n) => (
                <li
                  key={n.id}
                  style={{
                    padding: 10,
                    borderRadius: "var(--fi-radius)",
                    border: "1px solid var(--fi-border)",
                    background: n.readAt ? "transparent" : "var(--fi-overlay)",
                  }}
                >
                  <div style={{ fontSize: 13, fontWeight: 600 }}>{n.title}</div>
                  <div style={{ fontSize: 12, color: "var(--fi-muted)", marginTop: 2 }}>
                    {n.body}
                  </div>
                  {!n.readAt && (
                    <button
                      type="button"
                      onClick={() => markRead(n.id)}
                      style={{
                        marginTop: 6,
                        background: "transparent",
                        border: "none",
                        color: "var(--fi-accent-text)",
                        cursor: "pointer",
                        fontSize: 11,
                        padding: 0,
                      }}
                    >
                      Mark read
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
