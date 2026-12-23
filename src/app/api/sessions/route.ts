import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireApiAuth } from "@/lib/auth";
import { getBillingPeriodForDate, isValidBillingPeriod } from "@/lib/billing-period";
import { formatDateTR } from "@/lib/format";

const TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

const createSessionSchema = z.object({
  student_id: z.string().uuid("Geçerli bir öğrenci seçiniz."),
  session_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Tarih YYYY-AA-GG formatında olmalıdır."),
  session_time: z
    .string()
    .trim()
    .refine(
      (val) => val === "" || TIME_REGEX.test(val),
      "Saat SS:DD formatında olmalıdır (örn. 19:30)."
    )
    .optional()
    .default(""),
  notes: z.string().trim().max(1000).optional().default(""),
  // Sadece Admin tarafından gönderilebilen alanlar
  coach_id: z.string().uuid().optional(),
  billing_period: z
    .string()
    .refine(isValidBillingPeriod, "Geçersiz ödeme dönemi.")
    .optional(),
  is_carryover: z.boolean().optional(),
  unit_price_snapshot: z.number().min(0).optional(),
});

export async function GET(request: NextRequest) {
  const auth = await requireApiAuth(["admin", "coach"]);
  if (auth.error) return auth.error;

  const { searchParams } = new URL(request.url);
  const billingPeriod = searchParams.get("billing_period");

  let query = auth.supabase
    .from("zoom_sessions")
    .select(
      "*, coach:profiles!zoom_sessions_coach_id_fkey(id, full_name, email, specialty, is_active), student:students!zoom_sessions_student_id_fkey(id, full_name, category, package_name, status)"
    )
    .order("session_date", { ascending: false })
    .order("created_at", { ascending: false });

  // Katı veri izolasyonu: RLS'e ek olarak sunucu sorgusunda da coach_id zorunlu
  if (auth.profile.role === "coach") {
    query = query.eq("coach_id", auth.profile.id);
  }

  if (billingPeriod && isValidBillingPeriod(billingPeriod)) {
    query = query.eq("billing_period", billingPeriod);
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ sessions: data ?? [] });
}

export async function POST(request: Request) {
  const auth = await requireApiAuth(["admin", "coach"]);
  if (auth.error) return auth.error;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Geçersiz istek gövdesi." }, { status: 400 });
  }

  const parsed = createSessionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Form alanlarını kontrol edin." },
      { status: 400 }
    );
  }

  const isAdmin = auth.profile.role === "admin";
  const input = parsed.data;

  // Öğrenciyi doğrula (Koç için yalnızca kendi öğrencisi görünür)
  const { data: student, error: studentError } = await auth.supabase
    .from("students")
    .select("id, full_name, assigned_coach_id, category, status")
    .eq("id", input.student_id)
    .maybeSingle();

  if (studentError || !student) {
    return NextResponse.json(
      { error: "Öğrenci bulunamadı veya bu öğrenciye erişim yetkiniz yok." },
      { status: 404 }
    );
  }

  if (!isAdmin && student.assigned_coach_id !== auth.profile.id) {
    return NextResponse.json(
      { error: "Yalnızca size atanmış öğrenciler için görüşme ekleyebilirsiniz." },
      { status: 403 }
    );
  }

  const targetCoachId = isAdmin
    ? input.coach_id || student.assigned_coach_id
    : auth.profile.id;

  const isCarryover = isAdmin ? Boolean(input.is_carryover) : false;
  const computedPeriod = getBillingPeriodForDate(input.session_date);
  const targetBillingPeriod =
    isAdmin && input.billing_period ? input.billing_period : computedPeriod;

  // Koç için dönem kilit kontrolü
  if (!isAdmin) {
    const { data: lock } = await auth.supabase
      .from("payroll_locks")
      .select("is_locked")
      .eq("billing_period", targetBillingPeriod)
      .maybeSingle();

    if (lock?.is_locked) {
      return NextResponse.json(
        {
          error:
            "Bu ödeme dönemi yönetici tarafından kilitlenmiştir. Yeni görüşme kaydı eklenemez.",
        },
        { status: 403 }
      );
    }
  }

  // Mükerrer kayıt kontrolü: Aynı koç + aynı öğrenci + aynı tarih
  const { data: duplicate } = await auth.supabase
    .from("zoom_sessions")
    .select("id")
    .eq("coach_id", targetCoachId)
    .eq("student_id", student.id)
    .eq("session_date", input.session_date)
    .maybeSingle();

  if (duplicate) {
    return NextResponse.json(
      {
        code: "DUPLICATE_SESSION",
        error: `${student.full_name} için ${formatDateTR(
          input.session_date
        )} tarihinde zaten bir Zoom görüşmesi kayıtlı. Mükerrer kayıt engellendi.`,
      },
      { status: 409 }
    );
  }

  // Güncel kategori ücretini pricing_rules'tan al (snapshot)
  const { data: pricingRule } = await auth.supabase
    .from("pricing_rules")
    .select("unit_price")
    .eq("category", student.category)
    .maybeSingle();

  const unitPriceSnapshot =
    isAdmin && input.unit_price_snapshot !== undefined
      ? input.unit_price_snapshot
      : Number(pricingRule?.unit_price ?? 0);

  const { data: created, error: insertError } = await auth.supabase
    .from("zoom_sessions")
    .insert({
      coach_id: targetCoachId,
      student_id: student.id,
      student_name_snapshot: student.full_name,
      session_date: input.session_date,
      session_time: input.session_time,
      billing_period: targetBillingPeriod,
      is_carryover: isCarryover,
      category_snapshot: student.category,
      unit_price_snapshot: unitPriceSnapshot,
      notes: input.notes,
    })
    .select(
      "*, coach:profiles!zoom_sessions_coach_id_fkey(id, full_name, email, specialty, is_active), student:students!zoom_sessions_student_id_fkey(id, full_name, category, package_name, status)"
    )
    .single();

  if (insertError) {
    if (insertError.code === "23505") {
      return NextResponse.json(
        {
          code: "DUPLICATE_SESSION",
          error: `${student.full_name} için ${formatDateTR(
            input.session_date
          )} tarihinde zaten bir Zoom görüşmesi kayıtlı.`,
        },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: insertError.message }, { status: 400 });
  }

  return NextResponse.json(
    { session: created, message: "Zoom görüşmesi başarıyla kaydedildi." },
    { status: 201 }
  );
}
