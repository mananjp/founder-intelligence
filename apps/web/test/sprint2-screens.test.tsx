import React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("next/navigation", () => ({
  useParams: () => ({
    workspaceId: "00000000-0000-4000-8000-000000000001",
    ideaId: "00000000-0000-4000-8000-000000000002",
  }),
  usePathname: () =>
    "/workspace/00000000-0000-4000-8000-000000000001/ideas/00000000-0000-4000-8000-000000000002",
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => ({ get: () => null }),
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

import { getStoredAccessToken, setStoredAccessToken, clearStoredAccessToken } from "../src/lib/authToken";
import { showToast, subscribeToToasts } from "../src/lib/toast";
import { AppShell } from "../src/components/AppShell";
import { NotificationsBell } from "../src/components/NotificationsBell";
import LoginPage from "../src/app/login/page";
import WelcomePage from "../src/app/welcome/page";
import InterviewPage from "../src/app/workspace/[workspaceId]/ideas/[ideaId]/interview/page";
import ResearchSetupPage from "../src/app/workspace/[workspaceId]/ideas/[ideaId]/research-setup/page";
import ResearchLivePage from "../src/app/workspace/[workspaceId]/ideas/[ideaId]/research-live/page";
import EvidenceVaultPage from "../src/app/workspace/[workspaceId]/ideas/[ideaId]/evidence/page";
import ScorecardPage from "../src/app/workspace/[workspaceId]/ideas/[ideaId]/scorecard/page";
import IntelligenceHomePage from "../src/app/workspace/[workspaceId]/ideas/[ideaId]/page";

describe("Sprint 2 Web UI screens", () => {
  it("renders AppShell with 14 module links and NotificationsBell", () => {
    const html = renderToStaticMarkup(
      <AppShell
        workspaceId="00000000-0000-4000-8000-000000000001"
        ideaId="00000000-0000-4000-8000-000000000002"
      >
        <div>Shell content</div>
      </AppShell>,
    );
    expect(html).toContain("Evidence Vault");
    expect(html).toContain("Scorecard");
    expect(html).toContain("Reports");
    expect(html).toContain("Alerts");
    expect(html).toContain("Shell content");
  });

  it("renders NotificationsBell button with accessible label", () => {
    const html = renderToStaticMarkup(
      <NotificationsBell workspaceId="00000000-0000-4000-8000-000000000001" />,
    );
    expect(html).toContain("Notifications (0 unread)");
  });

  it("renders Login and Welcome pages", () => {
    const loginHtml = renderToStaticMarkup(<LoginPage />);
    expect(loginHtml).toContain("Sign in to Founder Intelligence");
    expect(loginHtml).toContain("Staging / Dev Bearer JWT");

    const welcomeHtml = renderToStaticMarkup(<WelcomePage />);
    expect(welcomeHtml).toContain("Select a Workspace");
    expect(welcomeHtml).toContain("Create workspace");
  });

  it("renders Interview, Research Setup, Research Live, Evidence Vault, Scorecard, and Home", () => {
    expect(renderToStaticMarkup(<InterviewPage />)).toContain(
      "Adaptive Founder Interview",
    );
    const setupHtml = renderToStaticMarkup(<ResearchSetupPage />);
    expect(setupHtml).toContain("Research Setup");
    expect(setupHtml).toContain("UAE");
    expect(setupHtml).toContain("India");

    expect(renderToStaticMarkup(<ResearchLivePage />)).toContain("Research Live");
    expect(renderToStaticMarkup(<EvidenceVaultPage />)).toContain(
      "Evidence Vault",
    );
    expect(renderToStaticMarkup(<ScorecardPage />)).toContain(
      "Opportunity Scorecard",
    );
    expect(renderToStaticMarkup(<IntelligenceHomePage />)).toContain(
      "Intelligence Home",
    );
  });

  it("handles authToken storage and toast notifications safely", () => {
    const store: Record<string, string> = {};
    const mockStorage = {
      getItem: (k: string) => store[k] ?? null,
      setItem: (k: string, v: string) => {
        store[k] = v;
      },
      removeItem: (k: string) => {
        delete store[k];
      },
      key: (i: number) => Object.keys(store)[i] ?? null,
      get length() {
        return Object.keys(store).length;
      },
    };
    (globalThis as unknown as { window: unknown }).window = {
      sessionStorage: mockStorage,
      localStorage: mockStorage,
      setTimeout: (fn: () => void) => {
        fn();
        return 1;
      },
    };

    setStoredAccessToken("jwt-abc-123");
    expect(getStoredAccessToken()).toBe("jwt-abc-123");
    clearStoredAccessToken();
    expect(getStoredAccessToken()).toBeUndefined();

    const received: string[] = [];
    const unsub = subscribeToToasts((toasts) => {
      if (toasts[0]) received.push(toasts[0].message);
    });
    showToast("Saved!", "success");
    expect(received).toContain("Saved!");
    unsub();

    delete (globalThis as unknown as { window?: unknown }).window;
  });
});
