import type { ReactNode } from "react";
import { AppShell } from "@/components/ui/app-shell";
import { requirePageRole } from "@/lib/auth";

export default async function CoachLayout({ children }: { children: ReactNode }) {
  const { profile } = await requirePageRole("coach");

  return <AppShell profile={profile}>{children}</AppShell>;
}
