import { requireRolePage } from "@/lib/auth/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { resolveStaffDisplayNames } from "@/lib/auth/staff-names";
import { AppShell } from "@/components/app-shell";
import { CasesClient, type SpCaseRow, type CounselingRow } from "@/components/cases/cases-client";

export const dynamic = "force-dynamic";

export default async function CasesPage() {
  const ctx = await requireRolePage([
    "admin",
    "guru_bk",
    "wali_kelas",
    "guru_wali",
    "siswa_ortu",
  ]);
  const supabase = await createSupabaseServerClient();
  const canManage = ctx.profile.role === "admin" || ctx.profile.role === "guru_bk";

  const [{ data: cases }, { data: counselingLogs }, { data: students }, { data: syncJobs }] =
    supabase
      ? await Promise.all([
          supabase
            .from("sp_cases")
            .select(
              "id, student_id, academic_period_id, sp_level, total_points_at_trigger, status, letter_number, gdrive_file_id, gdrive_pdf_url, issued_by, issued_at, created_at, student:students(id, nis, full_name, classes(name)), period:academic_periods(name)"
            )
            .order("created_at", { ascending: false })
            .limit(100),
          supabase
            .from("counseling_logs")
            .select(
              "id, student_id, sp_case_id, counselor_id, session_date, summary, follow_up_plan, is_private_bk, created_at, student:students(id, nis, full_name, classes(name))"
            )
            .order("session_date", { ascending: false })
            .limit(100),
          canManage
            ? supabase
                .from("students")
                .select("id, nis, full_name, classes(name)")
                .eq("is_active", true)
                .order("full_name", { ascending: true })
                .limit(300)
            : Promise.resolve({ data: [] }),
          canManage
            ? supabase
                .from("sync_jobs")
                .select("target_sp_case_id, status, last_error, updated_at")
                .order("updated_at", { ascending: false })
                .limit(150)
            : Promise.resolve({ data: [] }),
        ])
      : [{ data: [] }, { data: [] }, { data: [] }, { data: [] }];

  const typedCases = (cases as unknown as Omit<SpCaseRow, "issuer_name">[]) ?? [];
  const typedLogs =
    (counselingLogs as unknown as Omit<CounselingRow, "counselor_name">[]) ??
    [];

  const latestSyncByCase = new Map<
    string,
    { status: SpCaseRow["latest_sync_status"]; last_error: string | null }
  >();
  for (const job of syncJobs ?? []) {
    if (!latestSyncByCase.has(job.target_sp_case_id)) {
      latestSyncByCase.set(job.target_sp_case_id, {
        status: job.status as SpCaseRow["latest_sync_status"],
        last_error: job.last_error,
      });
    }
  }

  const staffMap = await resolveStaffDisplayNames([
    ...typedCases.map((c) => c.issued_by),
    ...typedLogs.map((l) => l.counselor_id),
  ]);

  const hydratedCases: SpCaseRow[] = typedCases.map((c) => {
    const sync = latestSyncByCase.get(c.id);
    return {
      ...c,
      issuer_name: c.issued_by ? staffMap.get(c.issued_by) ?? null : null,
      latest_sync_status: sync?.status ?? null,
      latest_sync_error: sync?.last_error ?? null,
    };
  });

  const hydratedLogs: CounselingRow[] = typedLogs.map((l) => ({
    ...l,
    counselor_name: staffMap.get(l.counselor_id) ?? "Guru BK",
  }));

  return (
    <AppShell profile={ctx.profile}>
      <CasesClient
        canManage={canManage}
        initialCases={hydratedCases}
        initialLogs={hydratedLogs}
        students={
          (students as unknown as {
            id: string;
            nis: string;
            full_name: string;
            classes?: { name: string } | null;
          }[]) ?? []
        }
      />
    </AppShell>
  );
}
