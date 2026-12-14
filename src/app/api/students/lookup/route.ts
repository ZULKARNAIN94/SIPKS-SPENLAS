import { NextResponse } from "next/server";
import { requireApiRole } from "@/lib/auth/guards";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function GET(req: Request) {
  const auth = await requireApiRole([
    "admin",
    "guru_bk",
    "wali_kelas",
    "guru_wali",
    "guru_mapel",
  ]);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(req.url);
  const qrToken = searchParams.get("qrToken")?.trim() ?? "";
  const q = searchParams.get("q")?.trim() ?? "";

  if (!qrToken && q.length < 2) {
    return NextResponse.json({ students: [] });
  }

  let query = auth.supabase
    .from("students")
    .select(
      "id, nis, full_name, class_id, classes(name), guru_wali:profiles!students_guru_wali_id_fkey(full_name)"
    )
    .eq("is_active", true)
    .limit(10);

  if (qrToken) {
    query = query.eq("qr_token", qrToken);
  } else {
    // Sanitize comma/parens agar filter .or aman
    const safe = q.replace(/[,()%*]/g, "");
    query = query.or(`full_name.ilike.%${safe}%,nis.ilike.%${safe}%`);
  }

  const { data: students, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  if (!students || students.length === 0) {
    return NextResponse.json({ students: [] });
  }

  const { data: activePeriod } = await auth.supabase
    .from("academic_periods")
    .select("id")
    .eq("is_active", true)
    .maybeSingle();

  const pointsByStudent = new Map<string, number>();
  if (activePeriod) {
    const ids = students.map((s) => s.id);
    // Hanya mengambil agregat angka total poin semester aktif tanpa membocorkan detail catatan pihak lain
    const admin = createSupabaseAdminClient();
    const { data: records } = await admin
      .from("violation_records")
      .select("student_id, points_snapshot")
      .eq("academic_period_id", activePeriod.id)
      .in("student_id", ids);

    for (const r of records ?? []) {
      pointsByStudent.set(
        r.student_id,
        (pointsByStudent.get(r.student_id) ?? 0) + r.points_snapshot
      );
    }
  }

  const enriched = students.map((s) => ({
    ...s,
    active_points: pointsByStudent.get(s.id) ?? 0,
  }));

  return NextResponse.json({ students: enriched });
}
