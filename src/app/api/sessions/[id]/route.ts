import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAuth } from "@/lib/auth";
import { getBillingPeriodForDate, isValidBillingPeriod } from "@/lib/billing-period";
import { formatDateTR } from "@/lib/format";

const TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

const updateSessionSchema = z.object({
  session_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Tarih YYYY-AA-GG formatında olmalıdır.")
    .optional(),
  session_time: z
    .string()
    .trim()
    .refine(
      (val) => val === "" || TIME_REGEX.test(val),
      "Saat SS:DD formatında olmalıdır (örn. 19:30)."
    )
    .optional(),
  notes: z.string().trim().max(1000).optional(),
  // Sadece Admin tarafından güncellenebilir alanlar
  billing_period: z
    .string()
    .refine(isValidBillingPeriod, "Geçersiz ödeme dönemi.")
    .optional(),
  is_carryover: z.boolean().optional(),
  unit_price_snapshot: z.number().min(0).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth(["admin", "coach"]);
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const isAdmin = auth.profile.role === "admin";

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Geçersiz istek gövdesi." }, { status: 400 });
  }

  const parsed = updateSessionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Form alanlarını kontrol edin." },
      { status: 400 }
    );
  }

  const { data: existing, error: fetchError } = await auth.supabase
    .from("zoom_sessions")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (fetchError || !existing) {
    return NextResponse.json({ error: "Görüşme kaydı bulunamadı." }, { status: 404 });
  }

  if (!isAdmin && existing.coach_id !== auth.profile.id) {
    return NextResponse.json(
      { error: "Yalnızca kendi görüşme kayıtlarınızı düzenleyebilirsiniz." },
      { status: 403 }
    );
  }

  const nextDate = parsed.data.session_date ?? existing.session_date;
  const nextPeriod = isAdmin
    ? parsed.data.billing_period ??
      (parsed.data.session_date && !(parsed.data.is_carryover ?? existing.is_carryover)
        ? getBillingPeriodForDate(nextDate)
        : existing.billing_period)
    : getBillingPeriodForDate(nextDate);

  // Koç için hem mevcut hem hedef dönem kilit kontrolü
  if (!isAdmin) {
    const periodsToCheck = Array.from(new Set([existing.billing_period, nextPeriod]));
    const { data: locks } = await auth.supabase
      .from("payroll_locks")
      .select("billing_period, is_locked")
      .in("billing_period", periodsToCheck)
      .eq("is_locked", true);

    if (locks && locks.length > 0) {
      return NextResponse.json(
        { error: "Kilitli bir ödeme dönemindeki kayıtlar düzenlenemez." },
        { status: 403 }
      );
    }
  }

  // Tarih değiştiyse mükerrer kayıt kontrolü
  if (nextDate !== existing.session_date) {
    const { data: dup } = await auth.supabase
      .from("zoom_sessions")
      .select("id")
      .eq("coach_id", existing.coach_id)
      .eq("student_id", existing.student_id)
      .eq("session_date", nextDate)
      .neq("id", id)
      .maybeSingle();

    if (dup) {
      return NextResponse.json(
        {
          code: "DUPLICATE_SESSION",
          error: `${formatDateTR(nextDate)} tarihinde bu öğrenci için zaten başka bir görüşme kaydı bulunuyor.`,
        },
        { status: 409 }
      );
    }
  }

  const updatePayload: Record<string, unknown> = {
    session_date: nextDate,
    session_time:
      parsed.data.session_time !== undefined
        ? parsed.data.session_time
        : existing.session_time ?? "",
    billing_period: nextPeriod,
    notes: parsed.data.notes ?? existing.notes,
  };

  if (isAdmin) {
    if (parsed.data.is_carryover !== undefined) {
      updatePayload.is_carryover = parsed.data.is_carryover;
    }
    if (parsed.data.unit_price_snapshot !== undefined) {
      updatePayload.unit_price_snapshot = parsed.data.unit_price_snapshot;
    }
  }

  const { data: updated, error: updateError } = await auth.supabase
    .from("zoom_sessions")
    .update(updatePayload)
    .eq("id", id)
    .select(
      "*, coach:profiles!zoom_sessions_coach_id_fkey(id, full_name, email, specialty, is_active), student:students!zoom_sessions_student_id_fkey(id, full_name, category, package_name, status)"
    )
    .single();

  if (updateError) {
    if (updateError.code === "23505") {
      return NextResponse.json(
        {
          code: "DUPLICATE_SESSION",
          error: `${formatDateTR(nextDate)} tarihinde bu öğrenci için zaten bir görüşme kaydı bulunuyor.`,
        },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: updateError.message }, { status: 400 });
  }

  return NextResponse.json({
    session: updated,
    message: "Görüşme kaydı güncellendi.",
  });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth(["admin", "coach"]);
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const isAdmin = auth.profile.role === "admin";

  const { data: existing, error: fetchError } = await auth.supabase
    .from("zoom_sessions")
    .select("id, coach_id, billing_period")
    .eq("id", id)
    .maybeSingle();

  if (fetchError || !existing) {
    return NextResponse.json({ error: "Görüşme kaydı bulunamadı." }, { status: 404 });
  }

  if (!isAdmin) {
    if (existing.coach_id !== auth.profile.id) {
      return NextResponse.json(
        { error: "Yalnızca kendi görüşme kayıtlarınızı silebilirsiniz." },
        { status: 403 }
      );
    }

    const { data: lock } = await auth.supabase
      .from("payroll_locks")
      .select("is_locked")
      .eq("billing_period", existing.billing_period)
      .maybeSingle();

    if (lock?.is_locked) {
      return NextResponse.json(
        { error: "Bu ödeme dönemi kilitlenmiştir; görüşme kaydı silinemez." },
        { status: 403 }
      );
    }
  }

  const { error: deleteError } = await auth.supabase
    .from("zoom_sessions")
    .delete()
    .eq("id", id);

  if (deleteError) {
    return NextResponse.json({ error: deleteError.message }, { status: 400 });
  }

  return NextResponse.json({ message: "Görüşme kaydı silindi." });
}
