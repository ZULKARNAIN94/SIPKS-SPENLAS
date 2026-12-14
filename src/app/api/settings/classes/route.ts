import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiRole } from "@/lib/auth/guards";

const createClassSchema = z.object({
  name: z.string().trim().min(2).max(40),
  grade_level: z.number().int().min(1).max(12),
  wali_kelas_id: z.string().uuid().optional().nullable(),
  academic_period_id: z.string().uuid().optional().nullable(),
});

const updateClassSchema = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(2).max(40).optional(),
  grade_level: z.number().int().min(1).max(12).optional(),
  wali_kelas_id: z.string().uuid().optional().nullable(),
});

export async function POST(req: Request) {
  const auth = await requireApiRole(["admin"]);
  if (!auth.ok) return auth.response;

  const body = await req.json().catch(() => null);
  const parsed = createClassSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Input tidak valid" },
      { status: 400 }
    );
  }

  const { data, error } = await auth.supabase
    .from("classes")
    .insert({
      name: parsed.data.name,
      grade_level: parsed.data.grade_level,
      wali_kelas_id: parsed.data.wali_kelas_id || null,
      academic_period_id: parsed.data.academic_period_id || null,
    })
    .select("id, name, grade_level, wali_kelas_id, academic_period_id")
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
  const parsed = updateClassSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Input tidak valid" },
      { status: 400 }
    );
  }

  const { id, ...updates } = parsed.data;
  const { data, error } = await auth.supabase
    .from("classes")
    .update(updates)
    .eq("id", id)
    .select("id, name, grade_level, wali_kelas_id, academic_period_id")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ data });
}
