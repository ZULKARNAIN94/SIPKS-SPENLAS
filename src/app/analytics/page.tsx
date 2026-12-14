import { requireRolePage } from "@/lib/auth/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/app-shell";
import {
  AnalyticsClient,
  type AnalyticsRecord,
} from "@/components/analytics/analytics-client";
import type {
  AcademicPeriod,
  ClassRoom,
  SpRule,
  ViolationCategory,
} from "@/types/database";

export const dynamic = "force-dynamic";

export default async function AnalyticsPage() {
  const ctx = await requireRolePage([
    "admin",
    "guru_bk",
    "wali_kelas",
    "guru_wali",
  ]);
  const supabase = await createSupabaseServerClient();

  const [
    { data: periods },
    { data: classes },
    { data: categories },
    { data: spRules },
    { data: records },
  ] = supabase
    ? await Promise.all([
        supabase
          .from("academic_periods")
          .select("id, name, start_date, end_date, is_active")
          .order("start_date", { ascending: false }),
        supabase
          .from("classes")
          .select("id, name, grade_level, wali_kelas_id, academic_period_id")
          .order("grade_level", { ascending: true })
          .order("name", { ascending: true }),
        supabase
          .from("violation_categories")
          .select("id, name, description, sort_order, is_active")
          .order("sort_order", { ascending: true }),
        supabase
          .from("sp_rules")
          .select("id, level, title, min_points, gdocs_template_id, is_active")
          .eq("is_active", true)
          .order("level", { ascending: true }),
        supabase
          .from("violation_records")
          .select(
            "id, student_id, academic_period_id, points_snapshot, occurred_at, student:students(id, nis, full_name, class_id, classes(id, name)), violation_type:violation_types(id, name, category_id, category:violation_categories(id, name))"
          )
          .order("occurred_at", { ascending: false })
          .limit(2000),
      ])
    : [{ data: [] }, { data: [] }, { data: [] }, { data: [] }, { data: [] }];

  const normalizedRecords: AnalyticsRecord[] = (records ?? []).map((r) => {
    const st = r.student as unknown as {
      id: string;
      nis: string;
      full_name: string;
      class_id: string;
      classes?: { id: string; name: string } | null;
    } | null;
    const vt = r.violation_type as unknown as {
      id: string;
      name: string;
      category_id: string;
      category?: { id: string; name: string } | null;
    } | null;

    return {
      id: r.id,
      student_id: r.student_id,
      academic_period_id: r.academic_period_id,
      points_snapshot: r.points_snapshot,
      occurred_at: r.occurred_at,
      student_nis: st?.nis ?? "-",
      student_name: st?.full_name ?? "Siswa",
      class_id: st?.class_id ?? "",
      class_name: st?.classes?.name ?? "-",
      category_id: vt?.category_id ?? "",
      category_name: vt?.category?.name ?? "Lainnya",
    };
  });

  return (
    <AppShell profile={ctx.profile}>
      <AnalyticsClient
        periods={(periods as AcademicPeriod[]) ?? []}
        classes={(classes as ClassRoom[]) ?? []}
        categories={(categories as ViolationCategory[]) ?? []}
        spRules={(spRules as SpRule[]) ?? []}
        records={normalizedRecords}
      />
    </AppShell>
  );
}
