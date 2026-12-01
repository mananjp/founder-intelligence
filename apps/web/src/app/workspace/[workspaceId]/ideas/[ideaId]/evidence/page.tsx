"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import type { Claim, ClaimStatus } from "@fi/contracts";
import { EvidenceBadge } from "@fi/ui";
import { apiFetch } from "@/lib/apiClient";
import { ErrorBanner, LoadingState } from "@/components/WorkspaceState";

interface ClaimEvidenceDetail {
  id: string;
  quote: string;
  stance: string;
  relevance: number;
  source: {
    url: string;
    title: string | null;
    publisher: string | null;
    publishedAt: string | null;
    accessedAt: string;
    sourceType: string;
  };
}

interface ClaimDetailData extends Claim {
  evidence: ClaimEvidenceDetail[];
  contradictions: {
    claimId: string;
    statement: string;
    status: ClaimStatus;
    note: string | null;
  }[];
}

const MODULES = ["", "market", "customer", "competitive", "demand", "pricing", "gtm"];
const STATUSES: string[] = [
  "",
  "verified",
  "supported",
  "directional",
  "conflicting",
  "inferred",
  "assumption",
  "unverified",
];

export default function EvidenceVaultPage() {
  const { workspaceId, ideaId } = useParams<{
    workspaceId: string;
    ideaId: string;
  }>();

  const [claims, setClaims] = useState<Claim[]>([]);
  const [moduleFilter, setModuleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [selected, setSelected] = useState<ClaimDetailData | null>(null);
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadClaims = useCallback(async () => {
    if (!workspaceId || !ideaId) return;
    try {
      setLoading(true);
      setError(null);
      const qs = new URLSearchParams();
      if (moduleFilter) qs.set("module", moduleFilter);
      if (statusFilter) qs.set("status", statusFilter);
      const suffix = qs.toString() ? `?${qs.toString()}` : "";
      const res = await apiFetch<{ data: Claim[] }>(
        `/v1/workspaces/${workspaceId}/ideas/${ideaId}/evidence/claims${suffix}`,
      );
      setClaims(res.data);
    } catch {
      setError("Failed to load Evidence Vault claims.");
    } finally {
      setLoading(false);
    }
  }, [workspaceId, ideaId, moduleFilter, statusFilter]);

  useEffect(() => {
    void loadClaims();
  }, [loadClaims]);

  const openClaim = async (claimId: string) => {
    try {
      setDetailLoading(true);
      const res = await apiFetch<{ data: ClaimDetailData }>(
        `/v1/workspaces/${workspaceId}/ideas/${ideaId}/evidence/claims/${claimId}`,
      );
      setSelected(res.data);
    } catch {
      setSelected(null);
    } finally {
      setDetailLoading(false);
    }
  };

  return (
    <main style={{ maxWidth: 1120, margin: "0 auto", padding: "24px" }}>
      <header style={{ marginBottom: 20 }}>
        <h1 style={{ margin: "0 0 6px" }}>Evidence Vault</h1>
        <p style={{ margin: 0, color: "var(--fi-muted)" }}>
          Every claim carries its confidence status badge, verbatim source quote, and contradictions.
        </p>
      </header>

      <div style={{ display: "flex", gap: 12, marginBottom: 18, flexWrap: "wrap" }}>
        <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}>
          <span>Module:</span>
          <select
            aria-label="Filter by module"
            value={moduleFilter}
            onChange={(e) => setModuleFilter(e.target.value)}
            style={{
              padding: "6px 10px",
              borderRadius: "var(--fi-radius)",
              border: "1px solid var(--fi-border-strong)",
              background: "var(--fi-surface)",
              color: "var(--fi-text)",
            }}
          >
            {MODULES.map((m) => (
              <option key={m} value={m}>
                {m || "All modules"}
              </option>
            ))}
          </select>
        </label>

        <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}>
          <span>Status:</span>
          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            style={{
              padding: "6px 10px",
              borderRadius: "var(--fi-radius)",
              border: "1px solid var(--fi-border-strong)",
              background: "var(--fi-surface)",
              color: "var(--fi-text)",
            }}
          >
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s || "All statuses"}
              </option>
            ))}
          </select>
        </label>
      </div>

      {loading && <LoadingState label="Loading claims..." />}
      {error && <ErrorBanner title="Evidence Vault unavailable" message={error} onRetry={loadClaims} />}

      {!loading && !error && (
        <div style={{ display: "grid", gap: 20, gridTemplateColumns: selected ? "1.3fr 1fr" : "1fr" }}>
          <section style={{ display: "grid", gap: 10 }}>
            {claims.length === 0 ? (
              <p style={{ color: "var(--fi-muted)" }}>
                No claims match the current filters.
              </p>
            ) : (
              claims.map((claim) => (
                <button
                  key={claim.id}
                  type="button"
                  onClick={() => openClaim(claim.id)}
                  style={{
                    textAlign: "left",
                    padding: 14,
                    borderRadius: "var(--fi-radius)",
                    border:
                      selected?.id === claim.id
                        ? "2px solid var(--fi-accent-text)"
                        : "1px solid var(--fi-border)",
                    background: "var(--fi-surface)",
                    color: "var(--fi-text)",
                    cursor: "pointer",
                    display: "grid",
                    gap: 8,
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                    <span style={{ fontSize: 12, color: "var(--fi-muted)", textTransform: "uppercase" }}>
                      {claim.module}
                    </span>
                    <EvidenceBadge status={claim.status} />
                  </div>
                  <div style={{ fontSize: 14, fontWeight: 500 }}>{claim.statement}</div>
                </button>
              ))
            )}
          </section>

          {selected && (
            <aside
              aria-label="Claim source drawer"
              style={{
                padding: 18,
                borderRadius: "var(--fi-radius)",
                background: "var(--fi-surface)",
                border: "1px solid var(--fi-border-strong)",
                alignSelf: "start",
                display: "grid",
                gap: 14,
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <EvidenceBadge status={selected.status} />
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  style={{
                    background: "transparent",
                    border: "none",
                    color: "var(--fi-muted)",
                    cursor: "pointer",
                  }}
                >
                  Close ✕
                </button>
              </div>
              <h2 style={{ margin: 0, fontSize: 16 }}>{selected.statement}</h2>

              {detailLoading && <LoadingState label="Loading evidence..." />}

              <div style={{ display: "grid", gap: 10 }}>
                <strong style={{ fontSize: 13 }}>Verbatim Sources ({selected.evidence.length})</strong>
                {selected.evidence.map((ev) => (
                  <div
                    key={ev.id}
                    style={{
                      padding: 12,
                      borderRadius: "var(--fi-radius)",
                      background: "var(--fi-overlay)",
                      border: "1px solid var(--fi-border)",
                      display: "grid",
                      gap: 6,
                    }}
                  >
                    <blockquote style={{ margin: 0, fontSize: 13, fontStyle: "italic" }}>
                      “{ev.quote}”
                    </blockquote>
                    <div style={{ fontSize: 12, color: "var(--fi-muted)" }}>
                      <a
                        href={ev.source.url}
                        target="_blank"
                        rel="noreferrer"
                        style={{ color: "var(--fi-accent-text)" }}
                      >
                        {ev.source.title || ev.source.publisher || ev.source.url}
                      </a>
                      <div>
                        Published: {ev.source.publishedAt ? ev.source.publishedAt.slice(0, 10) : "Unknown"} · Accessed:{" "}
                        {ev.source.accessedAt.slice(0, 10)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {selected.contradictions.length > 0 && (
                <div style={{ display: "grid", gap: 8 }}>
                  <strong style={{ fontSize: 13 }}>
                    Contradictions ({selected.contradictions.length})
                  </strong>
                  {selected.contradictions.map((c) => (
                    <div
                      key={c.claimId}
                      style={{
                        padding: 10,
                        borderRadius: "var(--fi-radius)",
                        border: "1px solid var(--fi-conflicting)",
                        fontSize: 13,
                      }}
                    >
                      <div>{c.statement}</div>
                      {c.note && (
                        <div style={{ fontSize: 12, color: "var(--fi-muted)", marginTop: 4 }}>
                          {c.note}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </aside>
          )}
        </div>
      )}
    </main>
  );
}
