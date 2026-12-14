import Link from "next/link";
import { requireRolePage } from "@/lib/auth/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { resolveStaffDisplayNames } from "@/lib/auth/staff-names";
import { AppShell } from "@/components/app-shell";
import { StudentDossierClient } from "@/components/students/student-dossier-client";
import type { AcademicPeriod, SpRule, SpStatus } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function StudentDossierPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const ctx = await requireRolePage([
    "admin",
    "guru_bk",
    "wali_kelas",
    "guru_wali",
    "siswa_ortu",
  ]);
  const { id } = await params;
  const supabase = await createSupabaseServerClient();

  if (!supabase) {
    return (
      <AppShell profile={ctx.profile}>
        <p className="text-sm text-slate-600">Supabase belum dikonfigurasi.</p>
      </AppShell>
    );
  }

  // RLS otomatis membatasi hanya siswa yang berhak diakses peran login
  const { data: student } = await supabase
    .from("students")
    .select(
      "id, nis, full_name, guru_wali_id, parent_name, is_active, classes(id, name, grade_level, wali_kelas_id)"
    )
    .eq("id", id)
    .maybeSingle();

  if (!student) {
    return (
      <AppShell profile={ctx.profile}>
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
          <h1 className="text-base font-bold text-slate-900">
            Data Siswa Tidak Tersedia
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Siswa tidak ditemukan atau berada di luar cakupan hak akses Anda.
          </p>
          <Link
            href="/dashboard"
            className="mt-4 inline-block rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white"
          >
            Kembali ke Ringkasan
          </Link>
        </div>
      </AppShell>
    );
  }

  const [
    { data: periods },
    { data: spRules },
    { data: records },
    { data: spCases },
    { data: counselingLogs },
  ] = await Promise.all([
    supabase
      .from("academic_periods")
      .select("id, name, start_date, end_date, is_active")
      .order("start_date", { ascending: false }),
    supabase
      .from("sp_rules")
      .select("id, level, title, min_points, gdocs_template_id, is_active")
      .eq("is_active", true)
      .order("level", { ascending: true }),
    supabase
      .from("violation_records")
      .select(
        "id, academic_period_id, points_snapshot, occurred_at, notes, evidence_path, recorded_by, violation_type:violation_types(code, name, category:violation_categories(name))"
      )
      .eq("student_id", id)
      .order("occurred_at", { ascending: false })
      .limit(200),
    supabase
      .from("sp_cases")
      .select(
        "id, academic_period_id, sp_level, total_points_at_trigger, status, letter_number, gdrive_pdf_url, issued_at, created_at"
      )
      .eq("student_id", id)
      .order("created_at", { ascending: false }),
    supabase
      .from("counseling_logs")
      .select(
        "id, counselor_id, session_date, summary, follow_up_plan, is_private_bk"
      )
      .eq("student_id", id)
      .order("session_date", { ascending: false })
      .limit(100),
  ]);

  const cls = student.classes as unknown as {
    id: string;
    name: string;
    grade_level: number;
    wali_kelas_id: string | null;
  } | null;

  const staffMap = await resolveStaffDisplayNames([
    student.guru_wali_id,
    cls?.wali_kelas_id,
    ...(records ?? []).map((r) => r.recorded_by),
    ...(counselingLogs ?? []).map((l) => l.counselor_id),
  ]);

  return (
    <AppShell profile={ctx.profile}>
      <StudentDossierClient
        student={{
          id: student.id,
          nis: student.nis,
          full_name: student.full_name,
          class_name: cls?.name ?? "-",
          wali_kelas_name: cls?.wali_kelas_id
            ? staffMap.get(cls.wali_kelas_id) ?? "-"
            : "-",
          guru_wali_name: student.guru_wali_id
            ? staffMap.get(student.guru_wali_id) ?? "-"
            : "-",
        }}
        periods={(periods as AcademicPeriod[]) ?? []}
        spRules={(spRules as SpRule[]) ?? []}
        records={(records ?? []).map((r) => {
          const vt = r.violation_type as unknown as {
            code: string;
            name: string;
            category?: { name: string } | null;
          } | null;
          return {
            id: r.id,
            academic_period_id: r.academic_period_id,
            points_snapshot: r.points_snapshot,
            occurred_at: r.occurred_at,
            notes: r.notes,
            evidence_path: r.evidence_path,
            recorder_name: staffMap.get(r.recorded_by) ?? "Guru",
            code: vt?.code ?? "-",
            violation_name: vt?.name ?? "-",
            category_name: vt?.category?.name ?? "-",
          };
        })}
        spCases={(spCases ?? []).map((c) => ({
          id: c.id,
          academic_period_id: c.academic_period_id,
          sp_level: c.sp_level as 1 | 2 | 3,
          total_points_at_trigger: c.total_points_at_trigger,
          status: c.status as SpStatus,
          letter_number: c.letter_number,
          gdrive_pdf_url: c.gdrive_pdf_url,
          created_at: c.created_at,
        }))}
        counselingLogs={(counselingLogs ?? []).map((l) => ({
          id: l.id,
          session_date: l.session_date,
          summary: l.summary,
          follow_up_plan: l.follow_up_plan,
          is_private_bk: l.is_private_bk,
          counselor_name: staffMap.get(l.counselor_id) ?? "Guru BK",
        }))}
      />
    </AppShell>
  );
}
