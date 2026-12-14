import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiRole } from "@/lib/auth/guards";

const createStudentSchema = z.object({
  nis: z.string().trim().min(2).max(32),
  full_name: z.string().trim().min(2).max(150),
  class_id: z.string().uuid(),
  guru_wali_id: z.string().uuid().optional().nullable(),
  parent_account_id: z.string().uuid().optional().nullable(),
  parent_email: z.string().trim().email().optional().nullable().or(z.literal("")),
  parent_name: z.string().trim().max(150).optional().nullable(),
});

const updateStudentSchema = z.object({
  id: z.string().uuid(),
  nis: z.string().trim().min(2).max(32).optional(),
  full_name: z.string().trim().min(2).max(150).optional(),
  class_id: z.string().uuid().optional(),
  guru_wali_id: z.string().uuid().optional().nullable(),
  parent_account_id: z.string().uuid().optional().nullable(),
  parent_email: z.string().trim().email().optional().nullable().or(z.literal("")),
  parent_name: z.string().trim().max(150).optional().nullable(),
  is_active: z.boolean().optional(),
});

const STUDENT_SELECT =
  "id, nis, qr_token, full_name, class_id, guru_wali_id, parent_account_id, parent_email, parent_name, is_active, classes(id, name, grade_level), guru_wali:profiles!students_guru_wali_id_fkey(id, full_name)";

export async function POST(req: Request) {
  const auth = await requireApiRole(["admin"]);
  if (!auth.ok) return auth.response;

  const body = await req.json().catch(() => null);
  const parsed = createStudentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Input tidak valid" },
      { status: 400 }
    );
  }

  const { data, error } = await auth.supabase
    .from("students")
    .insert({
      nis: parsed.data.nis,
      full_name: parsed.data.full_name,
      class_id: parsed.data.class_id,
      guru_wali_id: parsed.data.guru_wali_id || null,
      parent_account_id: parsed.data.parent_account_id || null,
      parent_email: parsed.data.parent_email || null,
      parent_name: parsed.data.parent_name || null,
      is_active: true,
    })
    .select(STUDENT_SELECT)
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
  const parsed = updateStudentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Input tidak valid" },
      { status: 400 }
    );
  }

  const { id, ...raw } = parsed.data;
  const updates = {
    ...raw,
    parent_email: raw.parent_email === "" ? null : raw.parent_email,
  };

  const { data, error } = await auth.supabase
    .from("students")
    .update(updates)
    .eq("id", id)
    .select(STUDENT_SELECT)
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ data });
}
