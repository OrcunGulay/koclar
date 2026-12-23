import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { Profile, UserRole } from "@/types/database";

export async function getCurrentAuthContext() {
  const { isConfigured } = getSupabaseEnv();
  if (!isConfigured) {
    return { supabase: null, user: null, profile: null, isConfigured: false };
  }

  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { supabase, user: null, profile: null, isConfigured: true };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  return {
    supabase,
    user,
    profile: (profile as Profile | null) ?? null,
    isConfigured: true,
  };
}

/**
 * Server Component sayfaları için zorunlu rol kontrolü.
 */
export async function requirePageRole(requiredRole: UserRole) {
  const ctx = await getCurrentAuthContext();

  if (!ctx.isConfigured || !ctx.supabase || !ctx.user || !ctx.profile) {
    redirect("/login");
  }

  if (!ctx.profile.is_active) {
    redirect("/login?hata=pasif");
  }

  if (ctx.profile.role !== requiredRole) {
    redirect(ctx.profile.role === "admin" ? "/admin" : "/koc");
  }

  return {
    supabase: ctx.supabase,
    user: ctx.user,
    profile: ctx.profile,
  };
}

/**
 * API Route Handler'ları için zorunlu oturum ve rol kontrolü.
 */
export async function requireApiAuth(allowedRoles?: UserRole[]) {
  const ctx = await getCurrentAuthContext();

  if (!ctx.isConfigured || !ctx.supabase) {
    return {
      error: NextResponse.json(
        { error: "Supabase yapılandırması eksik. Lütfen ortam değişkenlerini kontrol edin." },
        { status: 503 }
      ),
      supabase: null,
      user: null,
      profile: null,
    };
  }

  if (!ctx.user || !ctx.profile) {
    return {
      error: NextResponse.json(
        { error: "Oturum bulunamadı. Lütfen tekrar giriş yapın." },
        { status: 401 }
      ),
      supabase: null,
      user: null,
      profile: null,
    };
  }

  if (!ctx.profile.is_active) {
    return {
      error: NextResponse.json(
        { error: "Hesabınız yönetici tarafından pasif duruma alınmıştır." },
        { status: 403 }
      ),
      supabase: null,
      user: null,
      profile: null,
    };
  }

  if (allowedRoles && !allowedRoles.includes(ctx.profile.role)) {
    return {
      error: NextResponse.json(
        { error: "Bu işlem için yetkiniz bulunmamaktadır." },
        { status: 403 }
      ),
      supabase: null,
      user: null,
      profile: null,
    };
  }

  return {
    error: null,
    supabase: ctx.supabase,
    user: ctx.user,
    profile: ctx.profile,
  };
}
