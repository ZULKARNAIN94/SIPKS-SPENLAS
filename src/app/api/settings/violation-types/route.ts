import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiRole } from "@/lib/auth/guards";

const createTypeSchema = z.object({
  category_id: z.string().uuid(),
  code: z.string().trim().min(2).max(24).toUpperCase(),
  name: z.string().trim().min(2).max(150),
  points: z.number().int().min(1).max(500),
  description: z.string().trim().max(300).optional().nullable(),
});

const updateTypeSchema = z.object({
  id: z.string().uuid(),
  category_id: z.string().uuid().optional(),
  code: z.string().trim().min(2).max(24).toUpperCase().optional(),
  name: z.string().trim().min(2).max(150).optional(),
  points: z.number().int().min(1).max(500).optional(),
  description: z.string().trim().max(300).optional().nullable(),
  is_active: z.boolean().optional(),
});

export async function POST(req: Request) {
  const auth = await requireApiRole(["admin"]);
  if (!auth.ok) return auth.response;

  const body = await req.json().catch(() => null);
  const parsed = createTypeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Input tidak valid" },
      { status: 400 }
    );
  }

  const { data, error } = await auth.supabase
    .from("violation_types")
    .insert({
      category_id: parsed.data.category_id,
      code: parsed.data.code,
      name: parsed.data.name,
      points: parsed.data.points,
      description: parsed.data.description ?? null,
      is_active: true,
    })
    .select("id, category_id, code, name, points, description, is_active")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  await auth.supabase.from("audit_logs").insert({
    actor_id: auth.userId,
    action: "create_violation_type",
    entity_type: "violation_types",
    entity_id: data.id,
    metadata: { code: data.code, points: data.points },
  });

  return NextResponse.json({ data }, { status: 201 });
}

export async function PATCH(req: Request) {
  const auth = await requireApiRole(["admin"]);
  if (!auth.ok) return auth.response;

  const body = await req.json().catch(() => null);
  const parsed = updateTypeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Input tidak valid" },
      { status: 400 }
    );
  }

  const { id, ...updates } = parsed.data;
  const { data, error } = await auth.supabase
    .from("violation_types")
    .update(updates)
    .eq("id", id)
    .select("id, category_id, code, name, points, description, is_active")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  await auth.supabase.from("audit_logs").insert({
    actor_id: auth.userId,
    action: "update_violation_type",
    entity_type: "violation_types",
    entity_id: data.id,
    metadata: updates,
  });

  return NextResponse.json({ data });
}
