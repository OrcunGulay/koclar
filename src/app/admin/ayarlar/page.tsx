import { AdminSettingsClient } from "@/components/admin/admin-settings-client";
import { requirePageRole } from "@/lib/auth";
import { getSupabaseEnv } from "@/lib/supabase/env";
import type { PricingRule, Profile, Student } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
  const { supabase } = await requirePageRole("admin");
  const { isServiceRoleConfigured } = getSupabaseEnv();

  const [coachesRes, rulesRes, studentsRes] = await Promise.all([
    supabase
      .from("profiles")
      .select("*")
      .eq("role", "coach")
      .order("is_active", { ascending: false })
      .order("full_name", { ascending: true }),
    supabase
      .from("pricing_rules")
      .select("*")
      .order("category", { ascending: true }),
    supabase.from("students").select("id, assigned_coach_id, status"),
  ]);

  return (
    <AdminSettingsClient
      initialCoaches={(coachesRes.data ?? []) as Profile[]}
      initialRules={(rulesRes.data ?? []) as PricingRule[]}
      students={(studentsRes.data ?? []) as Pick<Student, "id" | "assigned_coach_id" | "status">[]}
      isServiceRoleConfigured={isServiceRoleConfigured}
    />
  );
}
