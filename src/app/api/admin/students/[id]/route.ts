import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAuth } from "@/lib/auth";

const updateStudentSchema = z.object({
  full_name: z.string().trim().min(2, "Öğrenci adı en az 2 karakter olmalıdır.").optional(),
  phone: z
    .string()
    .trim()
    .max(30, "Telefon numarası en fazla 30 karakter olabilir.")
    .optional(),
  category: z.string().trim().min(2, "Geçerli bir kategori seçiniz.").max(40).optional(),
  package_name: z.string().trim().min(2, "Paket adı en az 2 karakter olmalıdır.").optional(),
  status: z.enum(["Aktif", "Tamamlandı", "Pasif"]).optional(),
  notes: z.string().trim().max(1000).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth(["admin"]);
  if (auth.error) return auth.error;

  const { id } = await context.params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Geçersiz istek gövdesi." }, { status: 400 });
  }

  const parsed = updateStudentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Form alanlarını kontrol edin." },
      { status: 400 }
    );
  }

  if (parsed.data.category) {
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
  }

  const { data, error } = await auth.supabase
    .from("students")
    .update(parsed.data)
    .eq("id", id)
    .select(
      "*, coach:profiles!students_assigned_coach_id_fkey(id, full_name, email, specialty, is_active)"
    )
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  if (!data) {
    return NextResponse.json({ error: "Öğrenci bulunamadı." }, { status: 404 });
  }

  return NextResponse.json({
    student: data,
    message: "Öğrenci bilgileri güncellendi.",
  });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth(["admin"]);
  if (auth.error) return auth.error;

  const { id } = await context.params;

  // Geçmiş Zoom görüşmesi varsa silme işlemini engelle
  const { count } = await auth.supabase
    .from("zoom_sessions")
    .select("id", { count: "exact", head: true })
    .eq("student_id", id);

  if (count && count > 0) {
    return NextResponse.json(
      {
        error:
          "Bu öğrencinin geçmiş Zoom görüşme kayıtları bulunduğu için silinemez. Öğrenci durumunu 'Pasif' veya 'Tamamlandı' olarak güncelleyebilirsiniz.",
      },
      { status: 409 }
    );
  }

  const { error } = await auth.supabase.from("students").delete().eq("id", id);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ message: "Öğrenci kaydı silindi." });
}
