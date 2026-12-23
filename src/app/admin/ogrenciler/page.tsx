import { AdminStudentsClient } from "@/components/admin/admin-students-client";
import { requirePageRole } from "@/lib/auth";
import { getBillingPeriodForDate } from "@/lib/billing-period";
import type { PricingRule, Profile, Student, ZoomSession } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function AdminStudentsPage() {
  const { supabase } = await requirePageRole("admin");

  const currentPeriod = getBillingPeriodForDate(new Date());

  const [studentsRes, coachesRes, rulesRes, sessionsRes] = await Promise.all([
    supabase
      .from("students")
      .select(
        "*, coach:profiles!students_assigned_coach_id_fkey(id, full_name, email, specialty, is_active)"
      )
      .order("created_at", { ascending: false }),
    supabase
      .from("profiles")
      .select("*")
      .eq("role", "coach")
      .order("is_active", { ascending: false })
      .order("full_name", { ascending: true }),
    supabase.from("pricing_rules").select("*"),
    supabase
      .from("zoom_sessions")
      .select("*")
      .eq("billing_period", currentPeriod),
  ]);

  return (
    <AdminStudentsClient
      initialStudents={(studentsRes.data ?? []) as Student[]}
      coaches={(coachesRes.data ?? []) as Profile[]}
      pricingRules={(rulesRes.data ?? []) as PricingRule[]}
      currentPeriod={currentPeriod}
      currentPeriodSessions={(sessionsRes.data ?? []) as ZoomSession[]}
    />
  );
}
