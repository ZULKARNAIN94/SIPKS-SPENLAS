import { requireRolePage } from "@/lib/auth/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/app-shell";
import { SettingsNav } from "@/components/settings/settings-nav";
import { UsersClassesClient } from "@/components/settings/users-classes-client";
import type { AcademicPeriod, ClassRoom, Profile } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function SettingsUsersPage() {
  const ctx = await requireRolePage(["admin"]);
  const supabase = await createSupabaseServerClient();

  const [{ data: profiles }, { data: classes }, { data: activePeriod }] =
    supabase
      ? await Promise.all([
          supabase
            .from("profiles")
            .select("id, full_name, role, email, is_active, created_at, updated_at")
            .order("role", { ascending: true })
            .order("full_name", { ascending: true }),
          supabase
            .from("classes")
            .select(
              "id, name, grade_level, wali_kelas_id, academic_period_id, wali_kelas:profiles!classes_wali_kelas_id_fkey(id, full_name, email)"
            )
            .order("grade_level", { ascending: true })
            .order("name", { ascending: true }),
          supabase
            .from("academic_periods")
            .select("id, name, start_date, end_date, is_active")
            .eq("is_active", true)
            .maybeSingle(),
        ])
      : [{ data: [] }, { data: [] }, { data: null }];

  return (
    <AppShell profile={ctx.profile}>
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Kelas, Penugasan Wali & Akun Pengguna
          </h1>
          <p className="mt-1 text-xs text-slate-600">
            Kelola daftar kelas beserta Wali Kelasnya, serta buat akun Guru BK,
            Wali Kelas, Guru Wali lintas kelas, Guru Mapel, dan Orang Tua/Siswa.
          </p>
        </div>

        <SettingsNav />

        <UsersClassesClient
          initialProfiles={(profiles as Profile[]) ?? []}
          initialClasses={(classes as unknown as ClassRoom[]) ?? []}
          activePeriod={(activePeriod as AcademicPeriod | null) ?? null}
        />
      </div>
    </AppShell>
  );
}
