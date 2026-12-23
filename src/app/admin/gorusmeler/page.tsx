import { AdminSessionsClient } from "@/components/admin/admin-sessions-client";
import { requirePageRole } from "@/lib/auth";
import { getBillingPeriodForDate } from "@/lib/billing-period";
import type { PayrollLock, PricingRule, Profile, Student, ZoomSession } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function AdminSessionsPage() {
  const { supabase } = await requirePageRole("admin");

  const [sessionsRes, coachesRes, studentsRes, rulesRes, locksRes] =
    await Promise.all([
      supabase
        .from("zoom_sessions")
        .select(
          "*, coach:profiles!zoom_sessions_coach_id_fkey(id, full_name, email, specialty, is_active), student:students!zoom_sessions_student_id_fkey(id, full_name, category, package_name, status)"
        )
        .order("session_date", { ascending: false })
        .order("created_at", { ascending: false }),
      supabase
        .from("profiles")
        .select("*")
        .eq("role", "coach")
        .order("full_name", { ascending: true }),
      supabase
        .from("students")
        .select(
          "*, coach:profiles!students_assigned_coach_id_fkey(id, full_name, email, specialty, is_active)"
        )
        .order("full_name", { ascending: true }),
      supabase.from("pricing_rules").select("*"),
      supabase.from("payroll_locks").select("*"),
    ]);

  const sessions = (sessionsRes.data ?? []) as ZoomSession[];
  const todayPeriod = getBillingPeriodForDate(new Date());
  const hasToday = sessions.some((s) => s.billing_period === todayPeriod);
  const latestPeriod = sessions
    .map((s) => s.billing_period)
    .sort((a, b) => b.localeCompare(a))[0];

  return (
    <AdminSessionsClient
      initialPeriod={hasToday ? todayPeriod : latestPeriod || todayPeriod}
      initialSessions={sessions}
      coaches={(coachesRes.data ?? []) as Profile[]}
      students={(studentsRes.data ?? []) as Student[]}
      pricingRules={(rulesRes.data ?? []) as PricingRule[]}
      initialLocks={(locksRes.data ?? []) as PayrollLock[]}
    />
  );
}
