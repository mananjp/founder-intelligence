"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import type { z } from "zod";
import { RunState } from "@fi/contracts";

type RunStateValue = z.infer<typeof RunState>;
import { apiFetch } from "@/lib/apiClient";
import { env } from "@/lib/env";
import { getStoredAccessToken } from "@/lib/authToken";
import { ErrorBanner, LoadingState } from "@/components/WorkspaceState";
import { showToast } from "@/lib/toast";

const STAGES: { key: RunStateValue; label: string }[] = [
  { key: "scoping", label: "Scope Questions" },
  { key: "planning", label: "Plan Tasks" },
  { key: "discovering", label: "Discover Sources" },
  { key: "fetching", label: "Fetch Documents" },
  { key: "extracting", label: "Extract Verbatim Evidence" },
  { key: "crosschecking", label: "Crosscheck & Derive Status" },
  { key: "synthesizing", label: "Synthesize Insights" },
  { key: "recommending", label: "Recommendations & Score Proposals" },
];

const TERMINAL_STATES = new Set<string>([
  "completed",
  "partial",
  "failed",
  "cancelled",
]);

interface RunRecord {
  id: string;
  state: RunStateValue;
  depth: string;
  last_completed_stage?: string | null;
  created_at?: string;
}

interface StreamLogEntry {
  id?: string;
  type: string;
  stage?: string;
  state?: string;
  note?: string;
  error?: string;
}

export default function ResearchLivePage() {
  const { workspaceId, ideaId } = useParams<{
    workspaceId: string;
    ideaId: string;
  }>();
  const searchParams = useSearchParams();
  const requestedRunId = searchParams.get("runId");

  const [run, setRun] = useState<RunRecord | null>(null);
  const [events, setEvents] = useState<StreamLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lastEventIdRef = useRef<string | null>(null);

  const loadRun = useCallback(async () => {
    if (!workspaceId || !ideaId) return;
    try {
      setLoading(true);
      setError(null);
      if (requestedRunId) {
        const res = await apiFetch<{ data: RunRecord }>(
          `/v1/workspaces/${workspaceId}/ideas/${ideaId}/research/runs/${requestedRunId}`,
        );
        setRun(res.data);
      } else {
        const res = await apiFetch<{ data: RunRecord[] }>(
          `/v1/workspaces/${workspaceId}/ideas/${ideaId}/research/runs`,
        );
        setRun(res.data[0] ?? null);
      }
    } catch {
      setError("Failed to load research run status.");
    } finally {
      setLoading(false);
    }
  }, [workspaceId, ideaId, requestedRunId]);

  useEffect(() => {
    void loadRun();
  }, [loadRun]);

  useEffect(() => {
    if (!run?.id || TERMINAL_STATES.has(run.state)) return;

    let cancelled = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    const controller = new AbortController();

    async function connectStream() {
      const token = getStoredAccessToken();
      const url = `${env.apiUrl}/v1/workspaces/${workspaceId}/ideas/${ideaId}/research/runs/${run!.id}/events`;
      try {
        const res = await fetch(url, {
          signal: controller.signal,
          headers: {
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...(lastEventIdRef.current
              ? { "Last-Event-ID": lastEventIdRef.current }
              : {}),
          },
        });
        if (!res.ok || !res.body) {
          throw new Error(`SSE status ${res.status}`);
        }
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        while (!cancelled) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split("\n\n");
          buffer = frames.pop() ?? "";
          for (const frame of frames) {
            let id: string | undefined;
            let dataStr = "";
            for (const line of frame.split("\n")) {
              if (line.startsWith("id:")) id = line.slice(3).trim();
              if (line.startsWith("data:")) dataStr += line.slice(5).trim();
            }
            if (id) lastEventIdRef.current = id;
            if (!dataStr) continue;
            try {
              const parsed = JSON.parse(dataStr) as StreamLogEntry;
              setEvents((prev) => [...prev, { ...parsed, id }]);
              if (parsed.type === "stage.started" && parsed.stage) {
                setRun((prev) =>
                  prev ? { ...prev, state: parsed.stage as RunStateValue } : prev,
                );
              } else if (parsed.type === "run.finished" && parsed.state) {
                setRun((prev) =>
                  prev ? { ...prev, state: parsed.state as RunStateValue } : prev,
                );
              }
            } catch {
              // ignore heartbeat/malformed frame
            }
          }
        }
      } catch {
        if (!cancelled) {
          reconnectTimer = setTimeout(() => {
            void connectStream();
          }, 2000);
        }
      }
    }

    void connectStream();

    return () => {
      cancelled = true;
      controller.abort();
      if (reconnectTimer) clearTimeout(reconnectTimer);
    };
  }, [run?.id, run?.state, workspaceId, ideaId]);

  const handleCancel = async () => {
    if (!run?.id) return;
    try {
      setCancelling(true);
      const res = await apiFetch<{ data: RunRecord }>(
        `/v1/workspaces/${workspaceId}/ideas/${ideaId}/research/runs/${run.id}/cancel`,
        { method: "POST" },
      );
      setRun(res.data);
      showToast("Research run cancellation requested.", "info");
    } catch {
      showToast("Failed to cancel research run.", "error");
    } finally {
      setCancelling(false);
    }
  };

  const activeIdx = run ? STAGES.findIndex((s) => s.key === run.state) : -1;

  return (
    <main style={{ maxWidth: 960, margin: "0 auto", padding: "24px" }}>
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
          <h1 style={{ margin: "0 0 6px" }}>Research Live</h1>
          <p style={{ margin: 0, color: "var(--fi-muted)" }}>
            Real-time pipeline progress with durable SSE replay.
          </p>
        </div>

        {run && !TERMINAL_STATES.has(run.state) && (
          <button
            type="button"
            disabled={cancelling}
            onClick={handleCancel}
            style={{
              padding: "8px 14px",
              borderRadius: "var(--fi-radius)",
              border: "1px solid var(--fi-border-strong)",
              background: "transparent",
              color: "var(--fi-text)",
              cursor: "pointer",
            }}
          >
            {cancelling ? "Cancelling..." : "Cancel Run"}
          </button>
        )}
      </header>

      {loading && <LoadingState label="Loading research run..." />}
      {error && <ErrorBanner title="Research run unavailable" message={error} onRetry={loadRun} />}

      {!loading && !error && !run && (
        <div
          style={{
            padding: 24,
            borderRadius: "var(--fi-radius)",
            background: "var(--fi-surface)",
            border: "1px solid var(--fi-border)",
          }}
        >
          <p style={{ margin: "0 0 12px" }}>No research runs started for this idea yet.</p>
          <Link
            href={`/workspace/${workspaceId}/ideas/${ideaId}/research-setup`}
            style={{ color: "var(--fi-accent-text)", fontWeight: 600 }}
          >
            Start a Research Run →
          </Link>
        </div>
      )}

      {!loading && run && (
        <div style={{ display: "grid", gap: 20 }}>
          <section
            style={{
              padding: 18,
              borderRadius: "var(--fi-radius)",
              background: "var(--fi-surface)",
              border: "1px solid var(--fi-border)",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <div>
              <div style={{ fontSize: 12, color: "var(--fi-muted)" }}>
                Run {run.id.slice(0, 8)} · Depth: {run.depth}
              </div>
              <div style={{ fontSize: 18, fontWeight: 700, marginTop: 4, textTransform: "capitalize" }}>
                Status: {run.state}
              </div>
            </div>

            {TERMINAL_STATES.has(run.state) && (
              <div style={{ display: "flex", gap: 12 }}>
                <Link
                  href={`/workspace/${workspaceId}/ideas/${ideaId}/evidence`}
                  style={{ color: "var(--fi-accent-text)", fontWeight: 600, textDecoration: "none" }}
                >
                  Open Evidence Vault →
                </Link>
                <Link
                  href={`/workspace/${workspaceId}/ideas/${ideaId}/scorecard`}
                  style={{ color: "var(--fi-accent-text)", fontWeight: 600, textDecoration: "none" }}
                >
                  View Scorecard →
                </Link>
              </div>
            )}
          </section>

          <section
            aria-label="Pipeline stage timeline"
            style={{
              display: "grid",
              gap: 10,
              padding: 18,
              borderRadius: "var(--fi-radius)",
              background: "var(--fi-surface)",
              border: "1px solid var(--fi-border)",
            }}
          >
            {STAGES.map((stage, idx) => {
              const isCompleted =
                run.state === "completed" ||
                (activeIdx >= 0 && idx < activeIdx);
              const isCurrent = run.state === stage.key;
              return (
                <div
                  key={stage.key}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    padding: "10px 12px",
                    borderRadius: "var(--fi-radius)",
                    border: "1px solid var(--fi-border)",
                    background: isCurrent ? "var(--fi-overlay)" : "transparent",
                  }}
                >
                  <span style={{ fontWeight: isCurrent ? 700 : 500 }}>
                    {isCompleted ? "✓" : isCurrent ? "▶" : "○"} {stage.label}
                  </span>
                  <span style={{ fontSize: 12, color: "var(--fi-muted)" }}>
                    {isCompleted ? "Done" : isCurrent ? "Running" : "Pending"}
                  </span>
                </div>
              );
            })}
          </section>

          {events.length > 0 && (
            <section
              aria-live="polite"
              style={{
                padding: 16,
                borderRadius: "var(--fi-radius)",
                background: "var(--fi-surface)",
                border: "1px solid var(--fi-border)",
              }}
            >
              <h2 style={{ margin: "0 0 10px", fontSize: 14 }}>Live Event Stream</h2>
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12, color: "var(--fi-muted)" }}>
                {events.slice(-15).map((ev, i) => (
                  <li key={ev.id ?? i}>
                    {ev.type} {ev.stage ? `(${ev.stage})` : ""} {ev.note ?? ""} {ev.error ?? ""}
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
