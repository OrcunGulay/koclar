import { redirect } from "next/navigation";
import { getCurrentAuthContext } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const ctx = await getCurrentAuthContext();

  if (!ctx.isConfigured || !ctx.user || !ctx.profile || !ctx.profile.is_active) {
    redirect("/login");
  }

  redirect(ctx.profile.role === "admin" ? "/admin" : "/koc");
}
