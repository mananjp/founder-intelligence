// Screen: Intelligence Home (Bible §33) — Executive dashboard for the project.
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { apiFetch } from "@/lib/apiClient";
import { LoadingState } from "@/components/WorkspaceState";

interface OverviewData {
  latestRun: { id: string; state: string; depth: string } | null;
  scorecard: { headline: string } | null;
  claimCounts: Record<string, number>;
  openAssumptionsCount: number;
  topRisks: string[];
}

const IDEA_MODULES = [
  {
    slug: "interview",
    title: "Adaptive Interview",
    description: "Refine your founder thesis and generate a structured Research Brief.",
  },
  {
    slug: "research-setup",
    title: "Research Setup",
    description: "Scope geography, depth, and research questions.",
  },
  {
    slug: "research-live",
    title: "Research Live",
    description: "Inspect active and completed research runs.",
  },
  {
    slug: "evidence",
    title: "Evidence Vault",
    description: "Claims, sources, confidence labels, and contradictions.",
  },
  {
    slug: "scorecard",
    title: "Scorecard",
    description: "Opportunity dimensions and evidence coverage.",
  },
  {
    slug: "competitors",
    title: "Competitors",
    description: "Competitive landscape and positioning profiles.",
  },
  {
    slug: "reports",
    title: "Reports & Quick Briefs",
    description:
      "Generate an evidence-backed quick brief from the latest completed research run and export to PDF.",
    primary: true,
  },
] as const;

export default function Page() {
  const params = useParams<{ workspaceId: string; ideaId: string }>();
  const workspaceId = params.workspaceId;
  const ideaId = params.ideaId;

  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);

  const loadOverview = useCallback(async () => {
    if (!workspaceId || !ideaId) return;
    try {
      setLoading(true);
      const res = await apiFetch<{ data: OverviewData }>(
        `/v1/workspaces/${workspaceId}/ideas/${ideaId}/overview`,
      );
      setOverview(res.data);
    } catch {
      setOverview(null);
    } finally {
      setLoading(false);
    }
  }, [workspaceId, ideaId]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  return (
    <main style={{ maxWidth: 1100, margin: "0 auto", padding: "32px 24px 56px" }}>
      <header style={{ marginBottom: 24 }}>
        <h1 style={{ margin: "0 0 8px" }}>Intelligence Home</h1>
        <p style={{ margin: 0, color: "var(--fi-muted)" }}>
          Executive hub for research runs, evidence, scoring, and generated reports.
        </p>
      </header>

      {loading && <LoadingState label="Loading overview..." />}

      {overview && (
        <section
          aria-label="Executive metrics"
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
            gap: 14,
            marginBottom: 24,
          }}
        >
          <div style={{ padding: 16, borderRadius: "var(--fi-radius)", background: "var(--fi-surface)", border: "1px solid var(--fi-border)" }}>
            <div style={{ fontSize: 12, color: "var(--fi-muted)" }}>Latest Run</div>
            <div style={{ fontSize: 18, fontWeight: 700, marginTop: 4, textTransform: "capitalize" }}>
              {overview.latestRun ? `${overview.latestRun.state} (${overview.latestRun.depth})` : "Not started"}
            </div>
          </div>
          <div style={{ padding: 16, borderRadius: "var(--fi-radius)", background: "var(--fi-surface)", border: "1px solid var(--fi-border)" }}>
            <div style={{ fontSize: 12, color: "var(--fi-muted)" }}>Opportunity Score</div>
            <div style={{ fontSize: 16, fontWeight: 700, marginTop: 4 }}>
              {overview.scorecard ? overview.scorecard.headline : "Not computed"}
            </div>
          </div>
          <div style={{ padding: 16, borderRadius: "var(--fi-radius)", background: "var(--fi-surface)", border: "1px solid var(--fi-border)" }}>
            <div style={{ fontSize: 12, color: "var(--fi-muted)" }}>Claims</div>
            <div style={{ fontSize: 18, fontWeight: 700, marginTop: 4 }}>
              {overview.claimCounts.total ?? 0} total ({overview.claimCounts.verified ?? 0} verified)
            </div>
          </div>
          <div style={{ padding: 16, borderRadius: "var(--fi-radius)", background: "var(--fi-surface)", border: "1px solid var(--fi-border)" }}>
            <div style={{ fontSize: 12, color: "var(--fi-muted)" }}>Open Assumptions</div>
            <div style={{ fontSize: 18, fontWeight: 700, marginTop: 4 }}>
              {overview.openAssumptionsCount}
            </div>
          </div>
        </section>
      )}

      {overview && overview.topRisks.length > 0 && (
        <section
          style={{
            padding: 16,
            borderRadius: "var(--fi-radius)",
            background: "var(--fi-surface)",
            border: "1px solid var(--fi-border)",
            marginBottom: 24,
          }}
        >
          <h2 style={{ margin: "0 0 8px", fontSize: 15 }}>Top Open Risks & Assumptions</h2>
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13 }}>
            {overview.topRisks.map((risk) => (
              <li key={risk}>{risk}</li>
            ))}
          </ul>
        </section>
      )}

      <section
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
          gap: 16,
        }}
      >
        {IDEA_MODULES.map((mod) => (
          <Link
            key={mod.slug}
            href={`/workspace/${workspaceId}/ideas/${ideaId}/${mod.slug}`}
            style={{
              display: "grid",
              gap: 8,
              padding: 20,
              borderRadius: "var(--fi-radius)",
              background: "var(--fi-surface)",
              border:
                "primary" in mod && mod.primary
                  ? "1px solid var(--fi-accent-text)"
                  : "1px solid var(--fi-border)",
              color: "var(--fi-text)",
              textDecoration: "none",
            }}
          >
            <strong style={{ fontSize: 16 }}>{mod.title}</strong>
            <span style={{ fontSize: 13, color: "var(--fi-muted)", lineHeight: 1.5 }}>
              {mod.description}
            </span>
          </Link>
        ))}
      </section>
    </main>
  );
}
