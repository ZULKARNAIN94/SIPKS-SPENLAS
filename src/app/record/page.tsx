import { requireRolePage } from "@/lib/auth/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/app-shell";
import { RecordClient } from "@/components/record/record-client";
import type {
  AcademicPeriod,
  ViolationCategory,
  ViolationRecordItem,
  ViolationType,
} from "@/types/database";

export const dynamic = "force-dynamic";

export default async function RecordViolationPage() {
  const ctx = await requireRolePage([
    "admin",
    "guru_bk",
    "wali_kelas",
    "guru_wali",
    "guru_mapel",
  ]);
  const supabase = await createSupabaseServerClient();

  const [
    { data: activePeriod },
    { data: categories },
    { data: types },
    { data: recentRecords },
  ] = supabase
    ? await Promise.all([
        supabase
          .from("academic_periods")
          .select("id, name, start_date, end_date, is_active")
          .eq("is_active", true)
          .maybeSingle(),
        supabase
          .from("violation_categories")
          .select("id, name, description, sort_order, is_active")
          .eq("is_active", true)
          .order("sort_order", { ascending: true }),
        supabase
          .from("violation_types")
          .select("id, category_id, code, name, points, description, is_active")
          .eq("is_active", true)
          .order("code", { ascending: true }),
        supabase
          .from("violation_records")
          .select(
            "id, student_id, academic_period_id, violation_type_id, points_snapshot, occurred_at, notes, evidence_path, recorded_by, student:students(id, nis, full_name, classes(name)), violation_type:violation_types(id, code, name, category:violation_categories(name)), recorder:profiles!violation_records_recorded_by_fkey(full_name)"
          )
          .order("occurred_at", { ascending: false })
          .order("id", { ascending: false })
          .limit(15),
      ])
    : [{ data: null }, { data: [] }, { data: [] }, { data: [] }];

  return (
    <AppShell profile={ctx.profile}>
      <RecordClient
        activePeriod={(activePeriod as AcademicPeriod | null) ?? null}
        categories={(categories as ViolationCategory[]) ?? []}
        violationTypes={(types as ViolationType[]) ?? []}
        initialRecords={
          (recentRecords as unknown as ViolationRecordItem[]) ?? []
        }
      />
    </AppShell>
  );
}
