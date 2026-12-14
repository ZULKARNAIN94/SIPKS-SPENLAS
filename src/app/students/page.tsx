import { requireRolePage } from "@/lib/auth/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/app-shell";
import { StudentsClient } from "@/components/students/students-client";
import type { ClassRoom, Profile, StudentRow } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function StudentsPage() {
  const ctx = await requireRolePage([
    "admin",
    "guru_bk",
    "wali_kelas",
    "guru_wali",
  ]);
  const supabase = await createSupabaseServerClient();

  const [{ data: students }, { data: classes }, { data: staffProfiles }] =
    supabase
      ? await Promise.all([
          supabase
            .from("students")
            .select(
              "id, nis, qr_token, full_name, class_id, guru_wali_id, parent_account_id, parent_email, parent_name, is_active, classes(id, name, grade_level), guru_wali:profiles!students_guru_wali_id_fkey(id, full_name)"
            )
            .order("full_name", { ascending: true })
            .limit(300),
          supabase
            .from("classes")
            .select("id, name, grade_level, wali_kelas_id, academic_period_id")
            .order("grade_level", { ascending: true })
            .order("name", { ascending: true }),
          ctx.profile.role === "admin"
            ? supabase
                .from("profiles")
                .select("id, full_name, role, email, is_active, created_at, updated_at")
                .eq("is_active", true)
                .order("full_name", { ascending: true })
            : Promise.resolve({ data: [] }),
        ])
      : [{ data: [] }, { data: [] }, { data: [] }];

  return (
    <AppShell profile={ctx.profile}>
      <StudentsClient
        isAdmin={ctx.profile.role === "admin"}
        initialStudents={(students as unknown as StudentRow[]) ?? []}
        classes={(classes as ClassRoom[]) ?? []}
        profiles={(staffProfiles as Profile[]) ?? []}
      />
    </AppShell>
  );
}
