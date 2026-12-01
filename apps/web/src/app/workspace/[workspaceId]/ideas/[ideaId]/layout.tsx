import type { ReactNode } from "react";
import { AppShell } from "@/components/AppShell";

export default async function IdeaLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ workspaceId: string; ideaId: string }>;
}) {
  const { workspaceId, ideaId } = await params;
  return (
    <AppShell workspaceId={workspaceId} ideaId={ideaId}>
      {children}
    </AppShell>
  );
}
