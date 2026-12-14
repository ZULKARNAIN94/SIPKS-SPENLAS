import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiRole } from "@/lib/auth/guards";

const updateCaseSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(["pending_review", "issued", "resolved"]),
  letter_number: z.string().trim().max(80).optional().nullable(),
});

export async function PATCH(req: Request) {
  const auth = await requireApiRole(["admin", "guru_bk"]);
  if (!auth.ok) return auth.response;

  const body = await req.json().catch(() => null);
  const parsed = updateCaseSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Input tidak valid" },
      { status: 400 }
    );
  }

  const updates: Record<string, unknown> = {
    status: parsed.data.status,
    letter_number: parsed.data.letter_number || null,
  };

  if (parsed.data.status === "issued") {
    updates.issued_by = auth.userId;
    updates.issued_at = new Date().toISOString();
  }

  const { data, error } = await auth.supabase
    .from("sp_cases")
    .update(updates)
    .eq("id", parsed.data.id)
    .select(
      "id, student_id, academic_period_id, sp_level, total_points_at_trigger, status, letter_number, gdrive_file_id, gdrive_pdf_url, issued_by, issued_at, created_at"
    )
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  await auth.supabase.from("audit_logs").insert({
    actor_id: auth.userId,
    action: "update_sp_case",
    entity_type: "sp_cases",
    entity_id: data.id,
    metadata: { status: data.status, letter_number: data.letter_number },
  });

  return NextResponse.json({ data });
}
