import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiRole } from "@/lib/auth/guards";

const createCounselingSchema = z.object({
  student_id: z.string().uuid(),
  sp_case_id: z.string().uuid().optional().nullable(),
  session_date: z.string().optional(),
  summary: z.string().trim().min(5).max(2000),
  follow_up_plan: z.string().trim().max(1000).optional().nullable(),
  is_private_bk: z.boolean().default(false),
});

export async function POST(req: Request) {
  const auth = await requireApiRole(["admin", "guru_bk"]);
  if (!auth.ok) return auth.response;

  const body = await req.json().catch(() => null);
  const parsed = createCounselingSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Input tidak valid" },
      { status: 400 }
    );
  }

  const { data, error } = await auth.supabase
    .from("counseling_logs")
    .insert({
      student_id: parsed.data.student_id,
      sp_case_id: parsed.data.sp_case_id || null,
      counselor_id: auth.userId,
      session_date: parsed.data.session_date
        ? new Date(parsed.data.session_date).toISOString()
        : new Date().toISOString(),
      summary: parsed.data.summary,
      follow_up_plan: parsed.data.follow_up_plan || null,
      is_private_bk: parsed.data.is_private_bk,
    })
    .select(
      "id, student_id, sp_case_id, counselor_id, session_date, summary, follow_up_plan, is_private_bk, created_at"
    )
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  await auth.supabase.from("audit_logs").insert({
    actor_id: auth.userId,
    action: "create_counseling_log",
    entity_type: "counseling_logs",
    entity_id: data.id,
    metadata: {
      student_id: data.student_id,
      is_private_bk: data.is_private_bk,
    },
  });

  return NextResponse.json({
    data: { ...data, counselor_name: auth.profile.full_name },
  }, { status: 201 });
}
