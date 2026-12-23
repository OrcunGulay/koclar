import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireApiAuth } from "@/lib/auth";

const ruleItemSchema = z.object({
  category: z
    .string()
    .trim()
    .min(2, "Kategori adı en az 2 karakter olmalıdır.")
    .max(40, "Kategori adı en fazla 40 karakter olabilir."),
  unit_price: z.number().min(0, "Birim ücret 0'dan küçük olamaz."),
  monthly_zoom_cap: z
    .number()
    .int("Zoom sınırı tam sayı olmalıdır.")
    .min(1, "Zoom sınırı en az 1 olmalıdır.")
    .max(31, "Zoom sınırı en fazla 31 olabilir."),
});

const updateRulesSchema = z.object({
  rules: z.array(ruleItemSchema).min(1),
});

export async function GET() {
  const auth = await requireApiAuth(["admin", "coach"]);
  if (auth.error) return auth.error;

  const { data, error } = await auth.supabase
    .from("pricing_rules")
    .select("*")
    .order("category", { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ rules: data ?? [] });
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

  const parsed = ruleItemSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Kategori bilgilerini kontrol edin." },
      { status: 400 }
    );
  }

  const normalizedName = parsed.data.category.trim();

  // Büyük/küçük harf duyarsız mükerrer kontrolü
  const { data: existingList } = await auth.supabase
    .from("pricing_rules")
    .select("category");

  const alreadyExists = (existingList ?? []).some(
    (item) =>
      item.category.toLocaleLowerCase("tr") === normalizedName.toLocaleLowerCase("tr")
  );

  if (alreadyExists) {
    return NextResponse.json(
      { error: `"${normalizedName}" kategorisi zaten tanımlı.` },
      { status: 409 }
    );
  }

  const { data, error } = await auth.supabase
    .from("pricing_rules")
    .insert({
      category: normalizedName,
      unit_price: parsed.data.unit_price,
      monthly_zoom_cap: parsed.data.monthly_zoom_cap,
    })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json(
    {
      rule: data,
      message: `"${data.category}" kategorisi başarıyla eklendi.`,
    },
    { status: 201 }
  );
}

export async function PATCH(request: Request) {
  const auth = await requireApiAuth(["admin"]);
  if (auth.error) return auth.error;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Geçersiz istek gövdesi." }, { status: 400 });
  }

  const parsed = updateRulesSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Ücret kurallarını kontrol edin." },
      { status: 400 }
    );
  }

  const { data, error } = await auth.supabase
    .from("pricing_rules")
    .upsert(parsed.data.rules, { onConflict: "category" })
    .select("*")
    .order("category", { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    rules: data ?? [],
    message: "Ücretlendirme kuralları ve Zoom sınırı güncellendi.",
  });
}

export async function DELETE(request: NextRequest) {
  const auth = await requireApiAuth(["admin"]);
  if (auth.error) return auth.error;

  const { searchParams } = new URL(request.url);
  const category = searchParams.get("category")?.trim();
  if (!category) {
    return NextResponse.json({ error: "Silinecek kategori belirtilmedi." }, { status: 400 });
  }

  const { count } = await auth.supabase
    .from("students")
    .select("id", { count: "exact", head: true })
    .eq("category", category);

  if (count && count > 0) {
    return NextResponse.json(
      {
        error: `"${category}" kategorisinde kayıtlı ${count} öğrenci bulunduğu için silinemez.`,
      },
      { status: 409 }
    );
  }

  const { error } = await auth.supabase
    .from("pricing_rules")
    .delete()
    .eq("category", category);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ message: `"${category}" kategorisi silindi.` });
}
