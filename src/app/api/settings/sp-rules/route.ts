import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiRole } from "@/lib/auth/guards";

const updateSpRuleSchema = z.object({
  id: z.string().uuid(),
  title: z.string().trim().min(2).max(100),
  min_points: z.number().int().min(1).max(2000),
  gdocs_template_id: z.string().trim().max(150).optional().nullable(),
  is_active: z.boolean(),
});

export async function PATCH(req: Request) {
  const auth = await requireApiRole(["admin"]);
  if (!auth.ok) return auth.response;

  const body = await req.json().catch(() => null);
  const parsed = updateSpRuleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Input tidak valid" },
      { status: 400 }
    );
  }

  const { id, ...updates } = parsed.data;
  const { data, error } = await auth.supabase
    .from("sp_rules")
    .update({
      title: updates.title,
      min_points: updates.min_points,
      gdocs_template_id: updates.gdocs_template_id || null,
      is_active: updates.is_active,
    })
    .eq("id", id)
    .select("id, level, title, min_points, gdocs_template_id, is_active")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  await auth.supabase.from("audit_logs").insert({
    actor_id: auth.userId,
    action: "update_sp_rule",
    entity_type: "sp_rules",
    entity_id: data.id,
    metadata: { level: data.level, min_points: data.min_points },
  });

  return NextResponse.json({ data });
}
