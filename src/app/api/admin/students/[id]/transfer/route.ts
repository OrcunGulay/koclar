import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAuth } from "@/lib/auth";

const transferSchema = z.object({
  to_coach_id: z.string().uuid("Geçerli bir hedef koç seçiniz."),
  note: z.string().trim().max(500).optional().default(""),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth(["admin"]);
  if (auth.error) return auth.error;

  const { id } = await context.params;

  const { data, error } = await auth.supabase
    .from("student_transfers")
    .select(
      "*, from_coach:profiles!student_transfers_from_coach_id_fkey(id, full_name), to_coach:profiles!student_transfers_to_coach_id_fkey(id, full_name), actor:profiles!student_transfers_transferred_by_fkey(id, full_name)"
    )
    .eq("student_id", id)
    .order("transferred_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ transfers: data ?? [] });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth(["admin"]);
  if (auth.error) return auth.error;

  const { id: studentId } = await context.params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Geçersiz istek gövdesi." }, { status: 400 });
  }

  const parsed = transferSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Aktarım bilgilerini kontrol edin." },
      { status: 400 }
    );
  }

  // Atomik RPC: geçmiş zoom_sessions eski koçta kalır, öğrenci yeni koça geçer, audit log yazılır.
  const { data: transfer, error } = await auth.supabase.rpc("transfer_student", {
    p_student_id: studentId,
    p_to_coach_id: parsed.data.to_coach_id,
    p_note: parsed.data.note,
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  const { data: updatedStudent } = await auth.supabase
    .from("students")
    .select(
      "*, coach:profiles!students_assigned_coach_id_fkey(id, full_name, email, specialty, is_active)"
    )
    .eq("id", studentId)
    .single();

  return NextResponse.json({
    transfer,
    student: updatedStudent,
    message:
      "Öğrenci yeni koça aktarıldı. Geçmiş görüşmeler eski koçun hakedişinde korundu.",
  });
}
