import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiRole } from "@/lib/auth/guards";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const roleEnum = z.enum([
  "admin",
  "guru_bk",
  "wali_kelas",
  "guru_wali",
  "guru_mapel",
  "siswa_ortu",
]);

const createUserSchema = z.object({
  full_name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(8).max(72),
  role: roleEnum,
});

const updateUserSchema = z.object({
  id: z.string().uuid(),
  full_name: z.string().trim().min(2).max(120).optional(),
  role: roleEnum.optional(),
  is_active: z.boolean().optional(),
});

export async function POST(req: Request) {
  const auth = await requireApiRole(["admin"]);
  if (!auth.ok) return auth.response;

  const body = await req.json().catch(() => null);
  const parsed = createUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Input tidak valid" },
      { status: 400 }
    );
  }

  const admin = createSupabaseAdminClient();
  const { data: createdAuth, error: authErr } =
    await admin.auth.admin.createUser({
      email: parsed.data.email,
      password: parsed.data.password,
      email_confirm: true,
    });

  if (authErr || !createdAuth.user) {
    return NextResponse.json(
      { error: authErr?.message ?? "Gagal membuat akun Auth" },
      { status: 400 }
    );
  }

  const { data: profile, error: profErr } = await admin
    .from("profiles")
    .insert({
      id: createdAuth.user.id,
      full_name: parsed.data.full_name,
      email: parsed.data.email,
      role: parsed.data.role,
      is_active: true,
    })
    .select("id, full_name, role, email, is_active, created_at, updated_at")
    .single();

  if (profErr) {
    await admin.auth.admin.deleteUser(createdAuth.user.id);
    return NextResponse.json({ error: profErr.message }, { status: 400 });
  }

  await admin.from("audit_logs").insert({
    actor_id: auth.userId,
    action: "create_user_account",
    entity_type: "profiles",
    entity_id: profile.id,
    metadata: { role: profile.role, email: profile.email },
  });

  return NextResponse.json({ data: profile }, { status: 201 });
}

export async function PATCH(req: Request) {
  const auth = await requireApiRole(["admin"]);
  if (!auth.ok) return auth.response;

  const body = await req.json().catch(() => null);
  const parsed = updateUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Input tidak valid" },
      { status: 400 }
    );
  }

  const { id, ...updates } = parsed.data;
  if (id === auth.userId && updates.is_active === false) {
    return NextResponse.json(
      { error: "Anda tidak dapat menonaktifkan akun Anda sendiri" },
      { status: 400 }
    );
  }

  const { data, error } = await auth.supabase
    .from("profiles")
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select("id, full_name, role, email, is_active, created_at, updated_at")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ data });
}
