"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { apiFetch } from "@/lib/apiClient";
import { ErrorBanner, LoadingState } from "@/components/WorkspaceState";
import { showToast } from "@/lib/toast";

interface DimensionEntry {
  score: number;
  evidenceCoverage: number;
  citedClaimIds: string[];
}

interface ScorecardRecord {
  id: string;
  overallScore: number;
  evidenceCoverage: number;
  scoringModelVersion: string;
  headline: string;
  createdAt: string;
  dimensions: Record<string, DimensionEntry>;
}

const DIMENSION_LABELS: Record<string, string> = {
  problem_severity: "Problem Severity",
  market_attractiveness: "Market Attractiveness",
  customer_willingness: "Customer Willingness",
  competitive_pressure: "Competitive Pressure",
  differentiation: "Differentiation",
  timing: "Timing",
  monetization: "Monetization",
  distribution_feasibility: "Distribution Feasibility",
  defensibility: "Defensibility",
  execution_fit: "Execution Fit",
};

export default function ScorecardPage() {
  const { workspaceId, ideaId } = useParams<{
    workspaceId: string;
    ideaId: string;
  }>();

  const [latest, setLatest] = useState<ScorecardRecord | null>(null);
  const [history, setHistory] = useState<ScorecardRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [computing, setComputing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadScorecard = useCallback(async () => {
    if (!workspaceId || !ideaId) return;
    try {
      setLoading(true);
      setError(null);
      const res = await apiFetch<{
        data: { latest: ScorecardRecord | null; history: ScorecardRecord[] };
      }>(`/v1/workspaces/${workspaceId}/ideas/${ideaId}/scorecard`);
      setLatest(res.data.latest);
      setHistory(res.data.history);
    } catch {
      setError("Failed to load opportunity scorecard.");
    } finally {
      setLoading(false);
    }
  }, [workspaceId, ideaId]);

  useEffect(() => {
    void loadScorecard();
  }, [loadScorecard]);

  const handleCompute = async () => {
    try {
      setComputing(true);
      const res = await apiFetch<{ data: ScorecardRecord }>(
        `/v1/workspaces/${workspaceId}/ideas/${ideaId}/scorecard/compute`,
        { method: "POST", body: JSON.stringify({}) },
      );
      setLatest(res.data);
      setHistory((prev) => [res.data, ...prev]);
      showToast("Scorecard computed.", "success");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Could not compute scorecard.",
        "error",
      );
    } finally {
      setComputing(false);
    }
  };

  return (
    <main style={{ maxWidth: 1040, margin: "0 auto", padding: "24px" }}>
      <header
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 20,
          flexWrap: "wrap",
          gap: 12,
        }}
      >
        <div>
          <h1 style={{ margin: "0 0 6px" }}>Opportunity Scorecard</h1>
          <p style={{ margin: 0, color: "var(--fi-muted)" }}>
            Deterministic 10-dimension rating paired with evidence coverage (ADR-0007).
          </p>
        </div>

        <button
          type="button"
          disabled={computing}
          onClick={handleCompute}
          style={{
            padding: "10px 16px",
            borderRadius: "var(--fi-radius)",
            border: "none",
            background: "var(--fi-accent)",
            color: "var(--fi-on-accent)",
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          {computing ? "Computing..." : "Compute Scorecard"}
        </button>
      </header>

      {loading && <LoadingState label="Loading scorecard..." />}
      {error && <ErrorBanner title="Scorecard unavailable" message={error} onRetry={loadScorecard} />}

      {!loading && !error && !latest && (
        <div
          style={{
            padding: 24,
            borderRadius: "var(--fi-radius)",
            background: "var(--fi-surface)",
            border: "1px solid var(--fi-border)",
          }}
        >
          <p style={{ margin: 0 }}>
            No scorecard computed yet. Complete a research run and click Compute Scorecard.
          </p>
        </div>
      )}

      {!loading && latest && (
        <div style={{ display: "grid", gap: 20 }}>
          <section
            style={{
              padding: 22,
              borderRadius: "var(--fi-radius)",
              background: "var(--fi-surface)",
              border: "1px solid var(--fi-accent-text)",
            }}
          >
            <div style={{ fontSize: 12, color: "var(--fi-muted)", textTransform: "uppercase" }}>
              Headline Opportunity Score · {latest.scoringModelVersion}
            </div>
            <div style={{ fontSize: 28, fontWeight: 700, marginTop: 6 }}>
              {latest.headline ||
                `${latest.overallScore.toFixed(1)} / 10 · ${Math.round(latest.evidenceCoverage * 100)}% evidence coverage`}
            </div>
          </section>

          <section
            style={{
              display: "grid",
              gap: 12,
              gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
            }}
          >
            {Object.entries(DIMENSION_LABELS).map(([key, label]) => {
              const dim = latest.dimensions?.[key];
              return (
                <div
                  key={key}
                  style={{
                    padding: 16,
                    borderRadius: "var(--fi-radius)",
                    background: "var(--fi-surface)",
                    border: "1px solid var(--fi-border)",
                    display: "grid",
                    gap: 6,
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <strong style={{ fontSize: 14 }}>{label}</strong>
                    <span style={{ fontWeight: 700 }}>
                      {dim ? `${dim.score.toFixed(1)} / 10` : "—"}
                    </span>
                  </div>
                  <div style={{ fontSize: 12, color: "var(--fi-muted)" }}>
                    {dim
                      ? `${Math.round(dim.evidenceCoverage * 100)}% evidence coverage · ${dim.citedClaimIds.length} claims`
                      : "Not scored"}
                  </div>
                </div>
              );
            })}
          </section>

          {history.length > 1 && (
            <section
              style={{
                padding: 16,
                borderRadius: "var(--fi-radius)",
                background: "var(--fi-surface)",
                border: "1px solid var(--fi-border)",
              }}
            >
              <h2 style={{ margin: "0 0 10px", fontSize: 15 }}>Score History</h2>
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13 }}>
                {history.map((h) => (
                  <li key={h.id}>
                    {h.createdAt.slice(0, 10)}: {h.headline}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </main>
  );
}
