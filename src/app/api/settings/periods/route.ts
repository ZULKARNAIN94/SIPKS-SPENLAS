import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiRole } from "@/lib/auth/guards";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const createPeriodSchema = z.object({
  name: z.string().trim().min(3).max(80),
  start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  is_active: z.boolean().default(false),
});

const activatePeriodSchema = z.object({
  id: z.string().uuid(),
});

export async function POST(req: Request) {
  const auth = await requireApiRole(["admin"]);
  if (!auth.ok) return auth.response;

  const body = await req.json().catch(() => null);
  const parsed = createPeriodSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Input tidak valid" },
      { status: 400 }
    );
  }

  if (parsed.data.end_date < parsed.data.start_date) {
    return NextResponse.json(
      { error: "Tanggal selesai harus >= tanggal mulai" },
      { status: 400 }
    );
  }

  const admin = createSupabaseAdminClient();
  if (parsed.data.is_active) {
    await admin
      .from("academic_periods")
      .update({ is_active: false })
      .eq("is_active", true);
  }

  const { data, error } = await admin
    .from("academic_periods")
    .insert(parsed.data)
    .select("id, name, start_date, end_date, is_active")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ data }, { status: 201 });
}

export async function PATCH(req: Request) {
  const auth = await requireApiRole(["admin"]);
  if (!auth.ok) return auth.response;

  const body = await req.json().catch(() => null);
  const parsed = activatePeriodSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "ID periode tidak valid" }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  await admin
    .from("academic_periods")
    .update({ is_active: false })
    .eq("is_active", true);

  const { data, error } = await admin
    .from("academic_periods")
    .update({ is_active: true })
    .eq("id", parsed.data.id)
    .select("id, name, start_date, end_date, is_active")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  await admin.from("audit_logs").insert({
    actor_id: auth.userId,
    action: "activate_academic_period",
    entity_type: "academic_periods",
    entity_id: data.id,
    metadata: { name: data.name },
  });

  return NextResponse.json({ data });
}
