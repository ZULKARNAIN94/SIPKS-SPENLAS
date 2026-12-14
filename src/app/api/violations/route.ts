import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiRole } from "@/lib/auth/guards";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const createViolationSchema = z.object({
  client_request_id: z.string().uuid(),
  student_id: z.string().uuid(),
  violation_type_id: z.string().uuid(),
  notes: z.string().trim().max(500).optional().nullable(),
  evidence_path: z.string().trim().max(300).optional().nullable(),
});

const RECORD_SELECT =
  "id, student_id, academic_period_id, violation_type_id, points_snapshot, occurred_at, notes, evidence_path, recorded_by, student:students(id, nis, full_name, classes(name)), violation_type:violation_types(id, code, name, category:violation_categories(name)), recorder:profiles!violation_records_recorded_by_fkey(full_name)";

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
  const cursorOccurredAt = searchParams.get("cursorOccurredAt");
  const limit = Math.min(
    50,
    Math.max(1, Number(searchParams.get("limit") ?? "20"))
  );

  let query = auth.supabase
    .from("violation_records")
    .select(RECORD_SELECT)
    .order("occurred_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(limit + 1);

  if (cursorOccurredAt) {
    query = query.lt("occurred_at", cursorOccurredAt);
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  const rows = data ?? [];
  const hasMore = rows.length > limit;
  const items = hasMore ? rows.slice(0, limit) : rows;
  const nextCursor =
    hasMore && items.length > 0 ? items[items.length - 1].occurred_at : null;

  return NextResponse.json({ items, nextCursor });
}

export async function POST(req: Request) {
  const auth = await requireApiRole([
    "admin",
    "guru_bk",
    "wali_kelas",
    "guru_wali",
    "guru_mapel",
  ]);
  if (!auth.ok) return auth.response;

  const body = await req.json().catch(() => null);
  const parsed = createViolationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Input tidak valid" },
      { status: 400 }
    );
  }

  // Idempotency check jika client retry dengan client_request_id yang sama
  const { data: existing } = await auth.supabase
    .from("violation_records")
    .select(RECORD_SELECT)
    .eq("client_request_id", parsed.data.client_request_id)
    .maybeSingle();

  if (existing) {
    return NextResponse.json({
      record: existing,
      deduplicated: true,
      totalPoints: null,
      latestPendingSp: null,
    });
  }

  const { data: activePeriod } = await auth.supabase
    .from("academic_periods")
    .select("id")
    .eq("is_active", true)
    .maybeSingle();

  if (!activePeriod) {
    return NextResponse.json(
      { error: "Belum ada periode akademik aktif" },
      { status: 400 }
    );
  }

  // points_snapshot diisi & divalidasi oleh trigger DB fn_before_violation_record_insert
  const { data: inserted, error } = await auth.supabase
    .from("violation_records")
    .insert({
      client_request_id: parsed.data.client_request_id,
      student_id: parsed.data.student_id,
      academic_period_id: activePeriod.id,
      violation_type_id: parsed.data.violation_type_id,
      points_snapshot: 1,
      notes: parsed.data.notes || null,
      evidence_path: parsed.data.evidence_path || null,
    })
    .select(RECORD_SELECT)
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  // Hitung total poin terbaru & cek SP pending via server client (tanpa membocorkan data orang lain)
  const admin = createSupabaseAdminClient();
  const [{ data: sumRows }, { data: pendingSp }] = await Promise.all([
    admin
      .from("violation_records")
      .select("points_snapshot")
      .eq("student_id", parsed.data.student_id)
      .eq("academic_period_id", activePeriod.id),
    admin
      .from("sp_cases")
      .select("id, sp_level, status, total_points_at_trigger")
      .eq("student_id", parsed.data.student_id)
      .eq("academic_period_id", activePeriod.id)
      .eq("status", "pending_review")
      .order("sp_level", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  const totalPoints = (sumRows ?? []).reduce(
    (acc, r) => acc + r.points_snapshot,
    0
  );

  return NextResponse.json(
    {
      record: inserted,
      deduplicated: false,
      totalPoints,
      latestPendingSp: pendingSp ?? null,
    },
    { status: 201 }
  );
}
