import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAuth } from "@/lib/auth";

const updateCoachSchema = z.object({
  full_name: z.string().trim().min(2, "Ad soyad en az 2 karakter olmalıdır.").optional(),
  specialty: z
    .string()
    .trim()
    .min(2, "Uzmanlık alanı en az 2 karakter olmalıdır.")
    .max(60, "Uzmanlık alanı en fazla 60 karakter olabilir.")
    .optional(),
  is_active: z.boolean().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth(["admin"]);
  if (auth.error) return auth.error;

  const { id } = await context.params;
  if (!id) {
    return NextResponse.json({ error: "Geçersiz koç kimliği." }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Geçersiz istek gövdesi." }, { status: 400 });
  }

  const parsed = updateCoachSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Form alanlarını kontrol edin." },
      { status: 400 }
    );
  }

  if (id === auth.profile.id && parsed.data.is_active === false) {
    return NextResponse.json(
      { error: "Kendi yönetici hesabınızı pasif yapamazsınız." },
      { status: 400 }
    );
  }

  const { data, error } = await auth.supabase
    .from("profiles")
    .update(parsed.data)
    .eq("id", id)
    .eq("role", "coach")
    .select("*")
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  if (!data) {
    return NextResponse.json({ error: "Koç bulunamadı." }, { status: 404 });
  }

  return NextResponse.json({ coach: data });
}
