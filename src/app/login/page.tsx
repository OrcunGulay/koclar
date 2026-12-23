import { redirect } from "next/navigation";
import { getCurrentAuthContext } from "@/lib/auth";
import { LoginForm } from "./login-form";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ hata?: string }>;
}) {
  const ctx = await getCurrentAuthContext();
  const params = await searchParams;

  if (ctx.isConfigured && ctx.user && ctx.profile && ctx.profile.is_active) {
    redirect(ctx.profile.role === "admin" ? "/admin" : "/koc");
  }

  return (
    <LoginForm
      isConfigured={ctx.isConfigured}
      initialErrorCode={params.hata ?? null}
    />
  );
}
