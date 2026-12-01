"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { env } from "@/lib/env";
import { setStoredAccessToken } from "@/lib/authToken";
import { showToast } from "@/lib/toast";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [devToken, setDevToken] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const hasSupabase = Boolean(env.supabaseUrl && env.supabaseAnonKey);

  const handleSupabaseSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!hasSupabase) {
      setError("Supabase auth env vars are not configured; paste a bearer JWT below.");
      return;
    }
    try {
      setLoading(true);
      setError(null);
      const endpoint =
        mode === "signin"
          ? `${env.supabaseUrl}/auth/v1/token?grant_type=password`
          : `${env.supabaseUrl}/auth/v1/signup`;
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: env.supabaseAnonKey,
        },
        body: JSON.stringify({ email, password }),
      });
      const data = (await res.json()) as {
        access_token?: string;
        error_description?: string;
        msg?: string;
      };
      if (!res.ok || !data.access_token) {
        throw new Error(data.error_description || data.msg || "Authentication failed");
      }
      setStoredAccessToken(data.access_token);
      showToast("Signed in.", "success");
      router.push("/welcome");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Authentication failed";
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleDevToken = (e: FormEvent) => {
    e.preventDefault();
    if (!devToken.trim()) {
      setError("Paste a valid bearer token.");
      return;
    }
    setStoredAccessToken(devToken.trim());
    showToast("Access token saved.", "success");
    router.push("/welcome");
  };

  return (
    <main style={{ maxWidth: 460, margin: "48px auto", padding: "0 20px" }}>
      <h1 style={{ marginBottom: 8 }}>
        {mode === "signin" ? "Sign in to Founder Intelligence" : "Create your account"}
      </h1>
      <p style={{ color: "var(--fi-muted)", marginBottom: 24 }}>
        Access your workspaces, adaptive interviews, and evidence-backed briefs.
      </p>

      <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
        <button
          type="button"
          onClick={() => setMode("signin")}
          style={{
            flex: 1,
            padding: "8px 12px",
            borderRadius: "var(--fi-radius)",
            border: "1px solid var(--fi-border-strong)",
            background: mode === "signin" ? "var(--fi-accent)" : "var(--fi-surface)",
            color: mode === "signin" ? "var(--fi-on-accent)" : "var(--fi-text)",
            cursor: "pointer",
            fontWeight: 600,
          }}
        >
          Sign in
        </button>
        <button
          type="button"
          onClick={() => setMode("signup")}
          style={{
            flex: 1,
            padding: "8px 12px",
            borderRadius: "var(--fi-radius)",
            border: "1px solid var(--fi-border-strong)",
            background: mode === "signup" ? "var(--fi-accent)" : "var(--fi-surface)",
            color: mode === "signup" ? "var(--fi-on-accent)" : "var(--fi-text)",
            cursor: "pointer",
            fontWeight: 600,
          }}
        >
          Sign up
        </button>
      </div>

      {error && (
        <div
          role="alert"
          style={{
            padding: 12,
            borderRadius: "var(--fi-radius)",
            border: "1px solid var(--fi-danger, #ef4444)",
            marginBottom: 16,
            fontSize: 13,
          }}
        >
          {error}
        </div>
      )}

      <form
        onSubmit={handleSupabaseSubmit}
        style={{
          display: "grid",
          gap: 14,
          padding: 20,
          borderRadius: "var(--fi-radius)",
          background: "var(--fi-surface)",
          border: "1px solid var(--fi-border)",
          marginBottom: 20,
        }}
      >
        <label style={{ display: "grid", gap: 6 }}>
          <span style={{ fontSize: 13, fontWeight: 600 }}>Email</span>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="founder@company.com"
            style={{
              padding: "10px 12px",
              borderRadius: "var(--fi-radius)",
              border: "1px solid var(--fi-border-strong)",
              background: "var(--fi-overlay)",
              color: "var(--fi-text)",
            }}
          />
        </label>

        <label style={{ display: "grid", gap: 6 }}>
          <span style={{ fontSize: 13, fontWeight: 600 }}>Password</span>
          <input
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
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
          disabled={loading}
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
          {loading ? "Authenticating..." : mode === "signin" ? "Sign in" : "Create account"}
        </button>
      </form>

      <form
        onSubmit={handleDevToken}
        style={{
          display: "grid",
          gap: 10,
          padding: 16,
          borderRadius: "var(--fi-radius)",
          background: "var(--fi-surface)",
          border: "1px solid var(--fi-border)",
        }}
      >
        <label style={{ display: "grid", gap: 6 }}>
          <span style={{ fontSize: 12, color: "var(--fi-muted)" }}>
            Staging / Dev Bearer JWT
          </span>
          <input
            type="password"
            value={devToken}
            onChange={(e) => setDevToken(e.target.value)}
            placeholder="eyJhbGciOi..."
            style={{
              padding: "8px 10px",
              borderRadius: "var(--fi-radius)",
              border: "1px solid var(--fi-border-strong)",
              background: "var(--fi-overlay)",
              color: "var(--fi-text)",
            }}
          />
        </label>
        <button
          type="submit"
          style={{
            padding: "8px 12px",
            borderRadius: "var(--fi-radius)",
            border: "1px solid var(--fi-border-strong)",
            background: "transparent",
            color: "var(--fi-text)",
            cursor: "pointer",
          }}
        >
          Continue with token
        </button>
      </form>
    </main>
  );
}
