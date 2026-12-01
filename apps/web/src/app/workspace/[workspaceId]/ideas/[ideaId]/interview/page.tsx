"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useParams, useRouter } from "next/navigation";
import type { InterviewSessionState, PostInterviewTurnResponse, ResearchBrief } from "@fi/contracts";
import { apiFetch } from "@/lib/apiClient";
import { ErrorBanner, LoadingState } from "@/components/WorkspaceState";
import { showToast } from "@/lib/toast";

const TRACKED_VARIABLES = [
  { key: "customer", label: "Target Customer" },
  { key: "geography", label: "Geography" },
  { key: "problem", label: "Problem Severity" },
  { key: "alternatives", label: "Current Alternatives" },
  { key: "businessModel", label: "Business Model" },
  { key: "knownEvidence", label: "Known Evidence" },
] as const;

export default function InterviewPage() {
  const { workspaceId, ideaId } = useParams<{
    workspaceId: string;
    ideaId: string;
  }>();
  const router = useRouter();

  const [session, setSession] = useState<InterviewSessionState | null>(null);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [finalizing, setFinalizing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [draftBrief, setDraftBrief] = useState<Partial<ResearchBrief> | null>(null);

  const loadSession = useCallback(async () => {
    if (!workspaceId || !ideaId) return;
    try {
      setLoading(true);
      setError(null);
      const res = await apiFetch<{ data: InterviewSessionState }>(
        `/v1/workspaces/${workspaceId}/ideas/${ideaId}/interview`,
      );
      setSession(res.data);
      if (res.data.latestBrief) {
        setDraftBrief(res.data.latestBrief);
      }
    } catch {
      setError("Failed to load interview session.");
    } finally {
      setLoading(false);
    }
  }, [workspaceId, ideaId]);

  useEffect(() => {
    void loadSession();
  }, [loadSession]);

  const sendTurn = async (e: FormEvent) => {
    e.preventDefault();
    const content = message.trim();
    if (!content) return;
    try {
      setSending(true);
      setError(null);
      const res = await apiFetch<{ data: PostInterviewTurnResponse }>(
        `/v1/workspaces/${workspaceId}/ideas/${ideaId}/interview/turns`,
        {
          method: "POST",
          body: JSON.stringify({ content }),
        },
      );
      setMessage("");
      setSession((prev) =>
        prev
          ? {
              ...prev,
              turns: [...prev.turns, res.data.founderTurn, res.data.assistantTurn],
              extractedVariables: res.data.extractedVariables,
              isComplete: res.data.isComplete,
              latestBrief: res.data.finalizedBrief ?? prev.latestBrief,
            }
          : prev,
      );
      if (res.data.finalizedBrief) {
        setDraftBrief(res.data.finalizedBrief);
      } else if (res.data.draftBrief) {
        setDraftBrief(res.data.draftBrief as Partial<ResearchBrief>);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send message. Try again.");
    } finally {
      setSending(false);
    }
  };

  const handleFinalize = async () => {
    if (!draftBrief) return;
    try {
      setFinalizing(true);
      await apiFetch<{ data: ResearchBrief }>(
        `/v1/workspaces/${workspaceId}/ideas/${ideaId}/interview/finalize`,
        {
          method: "POST",
          body: JSON.stringify({
            problem: draftBrief.problem ?? "Founder problem statement",
            customer: draftBrief.customer ?? "Target SMB customers",
            geography: draftBrief.geography?.length ? draftBrief.geography : ["UAE"],
            category: draftBrief.category ?? "B2B SaaS",
            alternatives: draftBrief.alternatives,
            businessModel: draftBrief.businessModel,
            differentiation: draftBrief.differentiation,
            knownEvidence: draftBrief.knownEvidence ?? [],
            unknowns: draftBrief.unknowns ?? [],
            researchQuestions: draftBrief.researchQuestions ?? [],
          }),
        },
      );
      showToast("Research brief confirmed.", "success");
      router.push(`/workspace/${workspaceId}/ideas/${ideaId}/research-setup`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not finalize brief.", "error");
    } finally {
      setFinalizing(false);
    }
  };

  const resolvedCount = TRACKED_VARIABLES.filter((v) => {
    const val = draftBrief?.[v.key as keyof ResearchBrief];
    return Array.isArray(val) ? val.length > 0 : Boolean(val);
  }).length;

  return (
    <main style={{ maxWidth: 960, margin: "0 auto", padding: "24px" }}>
      <header style={{ marginBottom: 20 }}>
        <h1 style={{ margin: "0 0 6px" }}>Adaptive Founder Interview</h1>
        <p style={{ margin: 0, color: "var(--fi-muted)" }}>
          Answer one focused question at a time to build a structured Research Brief.
        </p>
      </header>

      {loading && <LoadingState label="Loading interview..." />}
      {error && <ErrorBanner title="Interview error" message={error} onRetry={loadSession} />}

      {!loading && (
        <div style={{ display: "grid", gap: 20, gridTemplateColumns: "2fr 1fr" }}>
          <section
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 12,
              padding: 18,
              borderRadius: "var(--fi-radius)",
              background: "var(--fi-surface)",
              border: "1px solid var(--fi-border)",
            }}
          >
            <div style={{ display: "grid", gap: 10, maxHeight: 420, overflowY: "auto" }}>
              {(!session?.turns || session.turns.length === 0) && (
                <p style={{ color: "var(--fi-muted)", fontSize: 14 }}>
                  Describe your startup idea, target customer, and geography to start the interview.
                </p>
              )}
              {session?.turns.map((turn) => (
                <div
                  key={turn.id}
                  style={{
                    padding: "10px 14px",
                    borderRadius: "var(--fi-radius)",
                    background:
                      turn.role === "founder" ? "var(--fi-overlay)" : "var(--fi-bg)",
                    border: "1px solid var(--fi-border)",
                  }}
                >
                  <div style={{ fontSize: 11, fontWeight: 700, color: "var(--fi-muted)", marginBottom: 4 }}>
                    {turn.role === "founder" ? "FOUNDER" : "INTERVIEWER"}
                  </div>
                  <div style={{ fontSize: 14, whiteSpace: "pre-wrap" }}>{turn.content}</div>
                </div>
              ))}
            </div>

            <form onSubmit={sendTurn} style={{ display: "flex", gap: 10, marginTop: 8 }}>
              <input
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Type your response..."
                aria-label="Interview response"
                disabled={sending}
                style={{
                  flex: 1,
                  padding: "10px 12px",
                  borderRadius: "var(--fi-radius)",
                  border: "1px solid var(--fi-border-strong)",
                  background: "var(--fi-overlay)",
                  color: "var(--fi-text)",
                }}
              />
              <button
                type="submit"
                disabled={sending || !message.trim()}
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
                {sending ? "Thinking..." : "Send"}
              </button>
            </form>
          </section>

          <aside
            style={{
              display: "grid",
              gap: 14,
              alignContent: "start",
              padding: 18,
              borderRadius: "var(--fi-radius)",
              background: "var(--fi-surface)",
              border: "1px solid var(--fi-border)",
            }}
          >
            <div>
              <h2 style={{ margin: "0 0 6px", fontSize: 15 }}>
                Brief Coverage ({resolvedCount}/{TRACKED_VARIABLES.length})
              </h2>
              <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 6 }}>
                {TRACKED_VARIABLES.map((item) => {
                  const val = draftBrief?.[item.key as keyof ResearchBrief];
                  const done = Array.isArray(val) ? val.length > 0 : Boolean(val);
                  return (
                    <li key={item.key} style={{ fontSize: 13, color: done ? "var(--fi-text)" : "var(--fi-muted)" }}>
                      {done ? "✓" : "○"} {item.label}
                    </li>
                  );
                })}
              </ul>
            </div>

            {draftBrief && (
              <div style={{ borderTop: "1px solid var(--fi-border)", paddingTop: 12, display: "grid", gap: 6 }}>
                <strong style={{ fontSize: 13 }}>Brief Preview</strong>
                <div style={{ fontSize: 12, color: "var(--fi-muted)" }}>
                  Problem: {draftBrief.problem ?? "—"}
                </div>
                <div style={{ fontSize: 12, color: "var(--fi-muted)" }}>
                  Customer: {draftBrief.customer ?? "—"}
                </div>
                <button
                  type="button"
                  disabled={finalizing}
                  onClick={handleFinalize}
                  style={{
                    marginTop: 8,
                    padding: "10px 14px",
                    borderRadius: "var(--fi-radius)",
                    border: "none",
                    background: "var(--fi-accent)",
                    color: "var(--fi-on-accent)",
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  {finalizing ? "Confirming..." : "Confirm Brief & Setup Research"}
                </button>
              </div>
            )}
          </aside>
        </div>
      )}
    </main>
  );
}
