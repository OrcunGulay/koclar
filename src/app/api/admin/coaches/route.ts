import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAuth } from "@/lib/auth";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getSupabaseEnv } from "@/lib/supabase/env";

const createCoachSchema = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("password"),
    full_name: z.string().trim().min(2, "Ad soyad en az 2 karakter olmalıdır."),
    email: z.string().trim().email("Geçerli bir e-posta adresi giriniz."),
    specialty: z
      .string()
      .trim()
      .min(2, "Uzmanlık alanı en az 2 karakter olmalıdır.")
      .max(60, "Uzmanlık alanı en fazla 60 karakter olabilir."),
    password: z.string().min(8, "Şifre en az 8 karakter olmalıdır."),
  }),
  z.object({
    mode: z.literal("invite"),
    full_name: z.string().trim().min(2, "Ad soyad en az 2 karakter olmalıdır."),
    email: z.string().trim().email("Geçerli bir e-posta adresi giriniz."),
    specialty: z
      .string()
      .trim()
      .min(2, "Uzmanlık alanı en az 2 karakter olmalıdır.")
      .max(60, "Uzmanlık alanı en fazla 60 karakter olabilir."),
  }),
]);

export async function GET() {
  const auth = await requireApiAuth(["admin"]);
  if (auth.error) return auth.error;

  const { data, error } = await auth.supabase
    .from("profiles")
    .select("*")
    .eq("role", "coach")
    .order("is_active", { ascending: false })
    .order("full_name", { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ coaches: data ?? [] });
}

export async function POST(request: Request) {
  const auth = await requireApiAuth(["admin"]);
  if (auth.error) return auth.error;

  const { isServiceRoleConfigured } = getSupabaseEnv();
  if (!isServiceRoleConfigured) {
    return NextResponse.json(
      {
        error:
          "Yeni koç hesabı oluşturmak için sunucuda SUPABASE_SERVICE_ROLE_KEY tanımlı olmalıdır.",
      },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Geçersiz istek gövdesi." }, { status: 400 });
  }

  const parsed = createCoachSchema.safeParse(body);
  if (!parsed.success) {
    const firstMsg = parsed.error.issues[0]?.message ?? "Form alanlarını kontrol edin.";
    return NextResponse.json({ error: firstMsg }, { status: 400 });
  }

  const input = parsed.data;
  const normalizedEmail = input.email.toLowerCase();
  const adminClient = createAdminSupabaseClient();

  let createdUserId: string | null = null;

  try {
    if (input.mode === "password") {
      const { data, error } = await adminClient.auth.admin.createUser({
        email: normalizedEmail,
        password: input.password,
        email_confirm: true,
        user_metadata: { full_name: input.full_name },
      });

      if (error) {
        const msg = error.message.toLowerCase().includes("already")
          ? "Bu e-posta adresiyle kayıtlı bir kullanıcı zaten mevcut."
          : `Kullanıcı oluşturulamadı: ${error.message}`;
        return NextResponse.json({ error: msg }, { status: 409 });
      }
      createdUserId = data.user.id;
    } else {
      const appUrl = (
        process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"
      ).replace(/\/$/, "");
      const { data, error } = await adminClient.auth.admin.inviteUserByEmail(
        normalizedEmail,
        {
          redirectTo: `${appUrl}/api/auth/callback?next=/sifre-belirle`,
          data: { full_name: input.full_name },
        }
      );

      if (error) {
        const msg = error.message.toLowerCase().includes("already")
          ? "Bu e-posta adresiyle kayıtlı bir kullanıcı zaten mevcut."
          : `Davet gönderilemedi: ${error.message}`;
        return NextResponse.json({ error: msg }, { status: 409 });
      }
      createdUserId = data.user.id;
    }

    const { data: profile, error: profileError } = await adminClient
      .from("profiles")
      .insert({
        id: createdUserId,
        full_name: input.full_name,
        email: normalizedEmail,
        role: "coach",
        specialty: input.specialty,
        is_active: true,
      })
      .select("*")
      .single();

    if (profileError) {
      // Profil yazılamazsa yetim auth kullanıcısını geri al
      if (createdUserId) {
        await adminClient.auth.admin.deleteUser(createdUserId);
      }
      return NextResponse.json(
        { error: `Koç profili kaydedilemedi: ${profileError.message}` },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        coach: profile,
        message:
          input.mode === "invite"
            ? `${input.full_name} için davet bağlantısı e-posta adresine gönderildi.`
            : `${input.full_name} koç hesabı başarıyla oluşturuldu.`,
      },
      { status: 201 }
    );
  } catch (err) {
    if (createdUserId) {
      await adminClient.auth.admin.deleteUser(createdUserId).catch(() => undefined);
    }
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Koç oluşturulurken beklenmeyen bir hata oluştu.",
      },
      { status: 500 }
    );
  }
}
