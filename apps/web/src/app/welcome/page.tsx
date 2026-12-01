"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/apiClient";
import { clearStoredAccessToken } from "@/lib/authToken";
import { ErrorBanner, LoadingState } from "@/components/WorkspaceState";
import { showToast } from "@/lib/toast";

interface WorkspaceItem {
  id: string;
  name: string;
  role: string;
}

export default function WelcomePage() {
  const router = useRouter();
  const [workspaces, setWorkspaces] = useState<WorkspaceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [creating, setCreating] = useState(false);

  const loadWorkspaces = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await apiFetch<{ data: WorkspaceItem[] }>("/v1/workspaces");
      setWorkspaces(res.data);
    } catch {
      setError("Failed to load your workspaces.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadWorkspaces();
  }, [loadWorkspaces]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    try {
      setCreating(true);
      const res = await apiFetch<{ data: { id: string; name: string } }>(
        "/v1/workspaces",
        {
          method: "POST",
          body: JSON.stringify({ name: trimmed }),
        },
      );
      showToast("Workspace created.", "success");
      router.push(`/workspace/${res.data.id}/ideas`);
    } catch {
      showToast("Could not create workspace.", "error");
    } finally {
      setCreating(false);
    }
  };

  return (
    <main style={{ maxWidth: 820, margin: "0 auto", padding: "36px 24px" }}>
      <header
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 24,
        }}
      >
        <div>
          <h1 style={{ margin: "0 0 6px" }}>Select a Workspace</h1>
          <p style={{ margin: 0, color: "var(--fi-muted)" }}>
            Switch between team workspaces or create a new one.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            clearStoredAccessToken();
            router.push("/login");
          }}
          style={{
            padding: "8px 12px",
            borderRadius: "var(--fi-radius)",
            border: "1px solid var(--fi-border-strong)",
            background: "transparent",
            color: "var(--fi-text)",
            cursor: "pointer",
          }}
        >
          Sign out
        </button>
      </header>

      {loading && <LoadingState label="Loading workspaces..." />}
      {error && <ErrorBanner title="Workspaces unavailable" message={error} onRetry={loadWorkspaces} />}

      {!loading && !error && (
        <section style={{ display: "grid", gap: 12, marginBottom: 28 }}>
          {workspaces.length === 0 ? (
            <p style={{ color: "var(--fi-muted)" }}>
              No workspaces yet. Create your first workspace below.
            </p>
          ) : (
            workspaces.map((ws) => (
              <Link
                key={ws.id}
                href={`/workspace/${ws.id}/ideas`}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: 16,
                  borderRadius: "var(--fi-radius)",
                  background: "var(--fi-surface)",
                  border: "1px solid var(--fi-border)",
                  color: "var(--fi-text)",
                  textDecoration: "none",
                }}
              >
                <span style={{ fontWeight: 600 }}>{ws.name}</span>
                <span style={{ fontSize: 12, color: "var(--fi-muted)" }}>{ws.role}</span>
              </Link>
            ))
          )}
        </section>
      )}

      <form
        onSubmit={handleCreate}
        style={{
          display: "flex",
          gap: 10,
          padding: 18,
          borderRadius: "var(--fi-radius)",
          background: "var(--fi-surface)",
          border: "1px solid var(--fi-border)",
        }}
      >
        <input
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="New workspace name (e.g. Acme Labs)"
          aria-label="New workspace name"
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
          disabled={creating || !newName.trim()}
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
          {creating ? "Creating..." : "Create workspace"}
        </button>
      </form>
    </main>
  );
}
