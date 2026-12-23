import { CoachStudentsClient } from "@/components/coach/coach-students-client";
import { requirePageRole } from "@/lib/auth";
import { getBillingPeriodForDate } from "@/lib/billing-period";
import type { PricingRule, Student, ZoomSession } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function CoachStudentsPage() {
  const { supabase, profile } = await requirePageRole("coach");

  const [studentsRes, sessionsRes, rulesRes] = await Promise.all([
    supabase
      .from("students")
      .select("*")
      .eq("assigned_coach_id", profile.id)
      .order("status", { ascending: true })
      .order("full_name", { ascending: true }),
    supabase
      .from("zoom_sessions")
      .select("*")
      .eq("coach_id", profile.id),
    supabase.from("pricing_rules").select("*"),
  ]);

  const sessions = (sessionsRes.data ?? []) as ZoomSession[];
  const todayPeriod = getBillingPeriodForDate(new Date());
  const hasToday = sessions.some((s) => s.billing_period === todayPeriod);
  const latestPeriod = sessions
    .map((s) => s.billing_period)
    .sort((a, b) => b.localeCompare(a))[0];

  return (
    <CoachStudentsClient
      initialPeriod={hasToday ? todayPeriod : latestPeriod || todayPeriod}
      students={(studentsRes.data ?? []) as Student[]}
      sessions={sessions}
      pricingRules={(rulesRes.data ?? []) as PricingRule[]}
    />
  );
}
