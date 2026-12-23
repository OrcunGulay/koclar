import { CoachSessionsClient } from "@/components/coach/coach-sessions-client";
import { requirePageRole } from "@/lib/auth";
import { getBillingPeriodForDate } from "@/lib/billing-period";
import type { PayrollLock, PricingRule, Student, ZoomSession } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function CoachSessionsPage({
  searchParams,
}: {
  searchParams: Promise<{ ogrenci?: string }>;
}) {
  const { supabase, profile } = await requirePageRole("coach");
  const params = await searchParams;

  const [studentsRes, sessionsRes, rulesRes, locksRes] = await Promise.all([
    supabase
      .from("students")
      .select("*")
      .eq("assigned_coach_id", profile.id)
      .order("status", { ascending: true })
      .order("full_name", { ascending: true }),
    supabase
      .from("zoom_sessions")
      .select(
        "*, student:students!zoom_sessions_student_id_fkey(id, full_name, category, package_name, status)"
      )
      .eq("coach_id", profile.id)
      .order("session_date", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase.from("pricing_rules").select("*"),
    supabase.from("payroll_locks").select("*"),
  ]);

  const students = (studentsRes.data ?? []) as Student[];
  const sessions = (sessionsRes.data ?? []) as ZoomSession[];
  const pricingRules = (rulesRes.data ?? []) as PricingRule[];
  const payrollLocks = (locksRes.data ?? []) as PayrollLock[];

  const todayPeriod = getBillingPeriodForDate(new Date());
  const hasToday = sessions.some((s) => s.billing_period === todayPeriod);
  const latestPeriod = sessions
    .map((s) => s.billing_period)
    .sort((a, b) => b.localeCompare(a))[0];

  const preselectedStudentId = students.some((s) => s.id === params.ogrenci)
    ? params.ogrenci!
    : students.find((s) => s.status === "Aktif")?.id ?? students[0]?.id ?? "";

  return (
    <CoachSessionsClient
      profile={profile}
      initialPeriod={hasToday ? todayPeriod : latestPeriod || todayPeriod}
      initialStudentId={preselectedStudentId}
      students={students}
      initialSessions={sessions}
      pricingRules={pricingRules}
      payrollLocks={payrollLocks}
    />
  );
}
