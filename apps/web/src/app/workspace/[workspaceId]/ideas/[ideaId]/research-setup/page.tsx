"use client";

import { useState, type FormEvent } from "react";
import { useParams, useRouter } from "next/navigation";
import type { ResearchDepth } from "@fi/contracts";
import { apiFetch, ApiError } from "@/lib/apiClient";
import { showToast } from "@/lib/toast";

const GEO_OPTIONS = ["UAE", "India", "US", "UK", "EU", "Global"];

export default function ResearchSetupPage() {
  const { workspaceId, ideaId } = useParams<{
    workspaceId: string;
    ideaId: string;
  }>();
  const router = useRouter();

  const [depth, setDepth] = useState<ResearchDepth>("quick");
  const [selectedGeos, setSelectedGeos] = useState<string[]>(["UAE"]);
  const [goals, setGoals] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleGeo = (geo: string) => {
    setSelectedGeos((prev) =>
      prev.includes(geo) ? prev.filter((g) => g !== geo) : [...prev, geo],
    );
  };

  const handleStartRun = async (e: FormEvent) => {
    e.preventDefault();
    if (selectedGeos.length === 0) {
      setError("Select at least one target geography.");
      return;
    }
    try {
      setSubmitting(true);
      setError(null);
      const res = await apiFetch<{ data: { id: string } }>(
        `/v1/workspaces/${workspaceId}/ideas/${ideaId}/research/runs`,
        {
          method: "POST",
          body: JSON.stringify({
            depth,
            geography: selectedGeos,
            goals: goals
              .split("\n")
              .map((s) => s.trim())
              .filter(Boolean),
          }),
        },
      );
      showToast("Research run started.", "success");
      router.push(
        `/workspace/${workspaceId}/ideas/${ideaId}/research-live?runId=${res.data.id}`,
      );
    } catch (err) {
      if (err instanceof ApiError && err.code === "PLAN_LIMIT") {
        setError(`Plan limit reached: ${err.message}`);
      } else {
        setError(err instanceof Error ? err.message : "Could not start research run.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main style={{ maxWidth: 760, margin: "0 auto", padding: "24px" }}>
      <header style={{ marginBottom: 20 }}>
        <h1 style={{ margin: "0 0 6px" }}>Research Setup</h1>
        <p style={{ margin: 0, color: "var(--fi-muted)" }}>
          Configure research depth, target markets, and priority questions before launching.
        </p>
      </header>

      {error && (
        <div
          role="alert"
          style={{
            padding: 12,
            borderRadius: "var(--fi-radius)",
            border: "1px solid var(--fi-danger, #ef4444)",
            marginBottom: 16,
          }}
        >
          {error}
        </div>
      )}

      <form
        onSubmit={handleStartRun}
        style={{
          display: "grid",
          gap: 18,
          padding: 22,
          borderRadius: "var(--fi-radius)",
          background: "var(--fi-surface)",
          border: "1px solid var(--fi-border)",
        }}
      >
        <fieldset style={{ border: "none", padding: 0, margin: 0 }}>
          <legend style={{ fontWeight: 600, marginBottom: 8 }}>Research Depth</legend>
          <div style={{ display: "grid", gap: 8, gridTemplateColumns: "repeat(3, 1fr)" }}>
            {(["quick", "standard", "deep"] as const).map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setDepth(opt)}
                style={{
                  padding: "12px",
                  borderRadius: "var(--fi-radius)",
                  border:
                    depth === opt
                      ? "2px solid var(--fi-accent-text)"
                      : "1px solid var(--fi-border)",
                  background: depth === opt ? "var(--fi-overlay)" : "transparent",
                  color: "var(--fi-text)",
                  cursor: "pointer",
                  textTransform: "capitalize",
                  fontWeight: 600,
                }}
              >
                {opt}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset style={{ border: "none", padding: 0, margin: 0 }}>
          <legend style={{ fontWeight: 600, marginBottom: 8 }}>Target Geographies</legend>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {GEO_OPTIONS.map((geo) => {
              const selected = selectedGeos.includes(geo);
              return (
                <button
                  key={geo}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => toggleGeo(geo)}
                  style={{
                    padding: "6px 14px",
                    borderRadius: 999,
                    border: "1px solid var(--fi-border-strong)",
                    background: selected ? "var(--fi-accent)" : "transparent",
                    color: selected ? "var(--fi-on-accent)" : "var(--fi-text)",
                    cursor: "pointer",
                    fontSize: 13,
                  }}
                >
                  {geo}
                </button>
              );
            })}
          </div>
        </fieldset>

        <label style={{ display: "grid", gap: 6 }}>
          <span style={{ fontWeight: 600 }}>Focus Goals (one per line, optional)</span>
          <textarea
            rows={3}
            value={goals}
            onChange={(e) => setGoals(e.target.value)}
            placeholder="Validate SME willingness to pay in Dubai\nIdentify local compliance competitors"
            style={{
              padding: "10px 12px",
              borderRadius: "var(--fi-radius)",
              border: "1px solid var(--fi-border-strong)",
              background: "var(--fi-overlay)",
              color: "var(--fi-text)",
            }}
          />
        </label>

        <button
          type="submit"
          disabled={submitting}
          style={{
            padding: "12px 18px",
            borderRadius: "var(--fi-radius)",
            border: "none",
            background: "var(--fi-accent)",
            color: "var(--fi-on-accent)",
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          {submitting ? "Launching Run..." : "Start Research Run"}
        </button>
      </form>
    </main>
  );
}
