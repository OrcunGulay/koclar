import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAuth } from "@/lib/auth";

const createStudentSchema = z.object({
  full_name: z.string().trim().min(2, "Öğrenci adı en az 2 karakter olmalıdır."),
  phone: z
    .string()
    .trim()
    .max(30, "Telefon numarası en fazla 30 karakter olabilir.")
    .optional()
    .default(""),
  assigned_coach_id: z.string().uuid("Geçerli bir koç seçiniz."),
  category: z.string().trim().min(2, "Geçerli bir kategori seçiniz.").max(40),
  package_name: z.string().trim().min(2, "Paket adı en az 2 karakter olmalıdır."),
  status: z.enum(["Aktif", "Tamamlandı", "Pasif"]).default("Aktif"),
  notes: z.string().trim().max(1000).optional().default(""),
});

export async function GET() {
  const auth = await requireApiAuth(["admin"]);
  if (auth.error) return auth.error;

  const { data, error } = await auth.supabase
    .from("students")
    .select(
      "*, coach:profiles!students_assigned_coach_id_fkey(id, full_name, email, specialty, is_active)"
    )
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ students: data ?? [] });
}

export async function POST(request: Request) {
  const auth = await requireApiAuth(["admin"]);
  if (auth.error) return auth.error;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Geçersiz istek gövdesi." }, { status: 400 });
  }

  const parsed = createStudentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Form alanlarını kontrol edin." },
      { status: 400 }
    );
  }

  // Atanan koçun geçerli bir koç profili olduğunu doğrula
  const { data: coach } = await auth.supabase
    .from("profiles")
    .select("id, role")
    .eq("id", parsed.data.assigned_coach_id)
    .maybeSingle();

  if (!coach || coach.role !== "coach") {
    return NextResponse.json(
      { error: "Seçilen kullanıcı geçerli bir koç değil." },
      { status: 400 }
    );
  }

  // Seçilen kategorinin pricing_rules içinde tanımlı olduğunu doğrula
  const { data: validCategory } = await auth.supabase
    .from("pricing_rules")
    .select("category")
    .eq("category", parsed.data.category)
    .maybeSingle();

  if (!validCategory) {
    return NextResponse.json(
      { error: "Seçilen kategori sistemde tanımlı değil." },
      { status: 400 }
    );
  }

  const { data, error } = await auth.supabase
    .from("students")
    .insert(parsed.data)
    .select(
      "*, coach:profiles!students_assigned_coach_id_fkey(id, full_name, email, specialty, is_active)"
    )
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json(
    { student: data, message: `${data.full_name} başarıyla kaydedildi.` },
    { status: 201 }
  );
}
