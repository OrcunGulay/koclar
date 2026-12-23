import { AdminOverviewClient } from "@/components/admin/admin-overview-client";
import { requirePageRole } from "@/lib/auth";
import { getBillingPeriodForDate } from "@/lib/billing-period";
import type { PayrollLock, PricingRule, Profile, Student, ZoomSession } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function AdminOverviewPage() {
  const { supabase } = await requirePageRole("admin");

  const [coachesRes, studentsRes, sessionsRes, rulesRes, locksRes] =
    await Promise.all([
      supabase
        .from("profiles")
        .select("*")
        .eq("role", "coach")
        .order("full_name", { ascending: true }),
      supabase.from("students").select("*"),
      supabase
        .from("zoom_sessions")
        .select(
          "*, coach:profiles!zoom_sessions_coach_id_fkey(id, full_name, email, specialty, is_active), student:students!zoom_sessions_student_id_fkey(id, full_name, category, package_name, status)"
        )
        .order("session_date", { ascending: false }),
      supabase.from("pricing_rules").select("*"),
      supabase.from("payroll_locks").select("*"),
    ]);

  const coaches = (coachesRes.data ?? []) as Profile[];
  const students = (studentsRes.data ?? []) as Student[];
  const sessions = (sessionsRes.data ?? []) as ZoomSession[];
  const pricingRules = (rulesRes.data ?? []) as PricingRule[];
  const payrollLocks = (locksRes.data ?? []) as PayrollLock[];

  // Varsayılan dönem: bugünün 15-15 dönemi (eğer o dönemde hiç kayıt yoksa en son kayıtlı dönem seçilebilir)
  const todayPeriod = getBillingPeriodForDate(new Date());
  const hasTodaySessions = sessions.some((s) => s.billing_period === todayPeriod);
  const latestSessionPeriod = sessions
    .map((s) => s.billing_period)
    .sort((a, b) => b.localeCompare(a))[0];

  const initialPeriod = hasTodaySessions
    ? todayPeriod
    : latestSessionPeriod || todayPeriod;

  return (
    <AdminOverviewClient
      initialPeriod={initialPeriod}
      coaches={coaches}
      students={students}
      sessions={sessions}
      pricingRules={pricingRules}
      payrollLocks={payrollLocks}
    />
  );
}
