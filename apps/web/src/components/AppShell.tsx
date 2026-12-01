"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { NotificationsBell } from "./NotificationsBell";

const NAV_ITEMS = [
  { slug: "", label: "Overview" },
  { slug: "/interview", label: "Interview" },
  { slug: "/research-setup", label: "Research Setup" },
  { slug: "/research-live", label: "Research Live" },
  { slug: "/evidence", label: "Evidence Vault" },
  { slug: "/scorecard", label: "Scorecard" },
  { slug: "/competitors", label: "Competitors" },
  { slug: "/customers", label: "Customers" },
  { slug: "/assumptions", label: "Assumptions" },
  { slug: "/experiments", label: "Experiments" },
  { slug: "/decisions", label: "Decisions" },
  { slug: "/reports", label: "Reports" },
  { slug: "/radar", label: "Radar" },
  { slug: "/history", label: "History" },
] as const;

export function AppShell({
  workspaceId,
  ideaId,
  children,
}: {
  workspaceId: string;
  ideaId: string;
  children: ReactNode;
}) {
  const pathname = usePathname() ?? "";
  const base = `/workspace/${workspaceId}/ideas/${ideaId}`;

  return (
    <div style={{ display: "flex", minHeight: "100vh", background: "var(--fi-bg)" }}>
      <aside
        aria-label="Idea modules navigation"
        style={{
          width: 232,
          flexShrink: 0,
          borderRight: "1px solid var(--fi-border)",
          background: "var(--fi-surface)",
          padding: "20px 14px",
          display: "flex",
          flexDirection: "column",
          gap: 16,
        }}
      >
        <div style={{ display: "grid", gap: 6, padding: "0 8px" }}>
          <Link
            href="/welcome"
            style={{
              fontSize: 12,
              color: "var(--fi-muted)",
              textDecoration: "none",
            }}
          >
            ← Switch Workspace
          </Link>
          <Link
            href={`/workspace/${workspaceId}/ideas`}
            style={{
              fontSize: 14,
              fontWeight: 700,
              color: "var(--fi-text)",
              textDecoration: "none",
            }}
          >
            Founder Intelligence
          </Link>
        </div>

        <nav aria-label="Module links" style={{ display: "grid", gap: 4 }}>
          {NAV_ITEMS.map((item) => {
            const href = `${base}${item.slug}`;
            const active =
              item.slug === "" ? pathname === base : pathname.startsWith(href);
            return (
              <Link
                key={item.label}
                href={href}
                aria-current={active ? "page" : undefined}
                style={{
                  padding: "8px 10px",
                  borderRadius: "var(--fi-radius)",
                  fontSize: 13,
                  fontWeight: active ? 600 : 400,
                  background: active ? "var(--fi-overlay)" : "transparent",
                  color: active ? "var(--fi-accent-text)" : "var(--fi-text)",
                  textDecoration: "none",
                }}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </aside>

      <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
        <header
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "12px 24px",
            borderBottom: "1px solid var(--fi-border)",
            background: "var(--fi-surface)",
          }}
        >
          <nav aria-label="Breadcrumb" style={{ display: "flex", gap: 8, fontSize: 12, color: "var(--fi-muted)" }}>
            <Link href={`/workspace/${workspaceId}`} style={{ color: "var(--fi-accent-text)", textDecoration: "none" }}>
              Workspace
            </Link>
            <span aria-hidden="true">/</span>
            <Link href={`/workspace/${workspaceId}/ideas`} style={{ color: "var(--fi-accent-text)", textDecoration: "none" }}>
              Ideas
            </Link>
            <span aria-hidden="true">/</span>
            <span>{ideaId.slice(0, 8)}</span>
          </nav>

          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <Link
              href="/pricing"
              style={{ fontSize: 13, color: "var(--fi-muted)", textDecoration: "none" }}
            >
              Plans & Usage
            </Link>
            <NotificationsBell workspaceId={workspaceId} />
          </div>
        </header>

        <div style={{ flex: 1 }}>{children}</div>
      </div>
    </div>
  );
}
