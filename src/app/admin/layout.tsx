import type { ReactNode } from "react";
import { AppShell } from "@/components/ui/app-shell";
import { requirePageRole } from "@/lib/auth";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const { profile } = await requirePageRole("admin");

  return <AppShell profile={profile}>{children}</AppShell>;
}
