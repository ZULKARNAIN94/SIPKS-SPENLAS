import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiRole } from "@/lib/auth/guards";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const importRowSchema = z.object({
  nis: z.string().trim().min(2).max(32),
  full_name: z.string().trim().min(2).max(150),
  class_name: z.string().trim().min(1).max(40),
  guru_wali_email: z.string().trim().email().optional().or(z.literal("")),
  parent_name: z.string().trim().max(150).optional().or(z.literal("")),
  parent_email: z.string().trim().email().optional().or(z.literal("")),
});

const importPayloadSchema = z.object({
  rows: z.array(importRowSchema).min(1).max(500),
});

export async function POST(req: Request) {
  const auth = await requireApiRole(["admin"]);
  if (!auth.ok) return auth.response;

  const body = await req.json().catch(() => null);
  const parsed = importPayloadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ??
          "Format baris import tidak valid (maks. 500 baris per batch)",
      },
      { status: 400 }
    );
  }

  const admin = createSupabaseAdminClient();
  const [{ data: classes }, { data: profiles }] = await Promise.all([
    admin.from("classes").select("id, name"),
    admin.from("profiles").select("id, email, role").eq("is_active", true),
  ]);

  const classMap = new Map(
    (classes ?? []).map((c) => [c.name.trim().toLowerCase(), c.id])
  );
  const guruWaliMap = new Map(
    (profiles ?? [])
      .filter((p) => p.role === "guru_wali" || p.role === "admin")
      .map((p) => [p.email.trim().toLowerCase(), p.id])
  );
  const parentAccMap = new Map(
    (profiles ?? [])
      .filter((p) => p.role === "siswa_ortu")
      .map((p) => [p.email.trim().toLowerCase(), p.id])
  );

  const rowErrors: { rowIndex: number; nis: string; reason: string }[] = [];
  const validRecords: {
    nis: string;
    full_name: string;
    class_id: string;
    guru_wali_id: string | null;
    parent_account_id: string | null;
    parent_email: string | null;
    parent_name: string | null;
    is_active: boolean;
  }[] = [];

  parsed.data.rows.forEach((row, idx) => {
    const classId = classMap.get(row.class_name.toLowerCase());
    if (!classId) {
      rowErrors.push({
        rowIndex: idx + 1,
        nis: row.nis,
        reason: `Kelas "${row.class_name}" tidak ditemukan`,
      });
      return;
    }

    const gwEmail = row.guru_wali_email?.toLowerCase() ?? "";
    const guruWaliId = gwEmail ? guruWaliMap.get(gwEmail) ?? null : null;
    if (gwEmail && !guruWaliId) {
      rowErrors.push({
        rowIndex: idx + 1,
        nis: row.nis,
        reason: `Email Guru Wali "${row.guru_wali_email}" tidak ditemukan/nonaktif`,
      });
      return;
    }

    const pEmail = row.parent_email?.toLowerCase() ?? "";
    const parentAccId = pEmail ? parentAccMap.get(pEmail) ?? null : null;

    validRecords.push({
      nis: row.nis,
      full_name: row.full_name,
      class_id: classId,
      guru_wali_id: guruWaliId,
      parent_account_id: parentAccId,
      parent_email: row.parent_email || null,
      parent_name: row.parent_name || null,
      is_active: true,
    });
  });

  if (rowErrors.length > 0 && validRecords.length === 0) {
    return NextResponse.json(
      { error: "Seluruh baris gagal validasi", rowErrors },
      { status: 400 }
    );
  }

  const { error: upsertErr } = await admin
    .from("students")
    .upsert(validRecords, { onConflict: "nis" });

  if (upsertErr) {
    return NextResponse.json({ error: upsertErr.message }, { status: 400 });
  }

  await admin.from("audit_logs").insert({
    actor_id: auth.userId,
    action: "bulk_import_students",
    entity_type: "students",
    metadata: { importedCount: validRecords.length, skippedErrors: rowErrors.length },
  });

  return NextResponse.json({
    importedCount: validRecords.length,
    rowErrors,
  });
}
