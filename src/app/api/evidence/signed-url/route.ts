import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiRole } from "@/lib/auth/guards";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const querySchema = z.object({
  recordId: z.string().uuid(),
});

export async function GET(req: Request) {
  const auth = await requireApiRole([
    "admin",
    "guru_bk",
    "wali_kelas",
    "guru_wali",
    "guru_mapel",
    "siswa_ortu",
  ]);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(req.url);
  const parsed = querySchema.safeParse({
    recordId: searchParams.get("recordId"),
  });
  if (!parsed.success) {
    return NextResponse.json({ error: "recordId tidak valid" }, { status: 400 });
  }

  // Verifikasi otorisasi melalui RLS sebelum menerbitkan Signed URL
  const { data: record, error } = await auth.supabase
    .from("violation_records")
    .select("id, evidence_path")
    .eq("id", parsed.data.recordId)
    .maybeSingle();

  if (error || !record) {
    return NextResponse.json(
      { error: "Data tidak ditemukan atau tidak diizinkan" },
      { status: 404 }
    );
  }

  if (!record.evidence_path) {
    return NextResponse.json(
      { error: "Tidak ada foto bukti pada catatan ini" },
      { status: 404 }
    );
  }

  const admin = createSupabaseAdminClient();
  const { data: signed, error: signErr } = await admin.storage
    .from("violation-evidences")
    .createSignedUrl(record.evidence_path, 300);

  if (signErr || !signed) {
    return NextResponse.json(
      { error: "Gagal membuat tautan bukti sementara" },
      { status: 500 }
    );
  }

  return NextResponse.json({ signedUrl: signed.signedUrl });
}
