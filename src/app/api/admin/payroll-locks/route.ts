import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAuth } from "@/lib/auth";
import { isValidBillingPeriod } from "@/lib/billing-period";

const lockSchema = z.object({
  billing_period: z
    .string()
    .refine(isValidBillingPeriod, "Geçersiz ödeme dönemi formatı (YYYY-AA-15_YYYY-AA-15)."),
  is_locked: z.boolean(),
});

export async function GET() {
  const auth = await requireApiAuth(["admin", "coach"]);
  if (auth.error) return auth.error;

  const { data, error } = await auth.supabase
    .from("payroll_locks")
    .select("*")
    .order("billing_period", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ locks: data ?? [] });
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

  const parsed = lockSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Geçersiz dönem verisi." },
      { status: 400 }
    );
  }

  const { data, error } = await auth.supabase
    .from("payroll_locks")
    .upsert(
      {
        billing_period: parsed.data.billing_period,
        is_locked: parsed.data.is_locked,
        locked_at: new Date().toISOString(),
        locked_by: auth.profile.id,
      },
      { onConflict: "billing_period" }
    )
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    lock: data,
    message: parsed.data.is_locked
      ? "Ödeme dönemi kilitlendi. Koçlar bu döneme geriye dönük değişiklik yapamayacak."
      : "Ödeme dönemi kilidi açıldı.",
  });
}
