import { requireRolePage } from "@/lib/auth/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/app-shell";
import { SettingsNav } from "@/components/settings/settings-nav";
import { ViolationsSettingsClient } from "@/components/settings/violations-settings-client";
import type { ViolationCategory, ViolationType } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function SettingsViolationsPage() {
  const ctx = await requireRolePage(["admin"]);
  const supabase = await createSupabaseServerClient();

  const [{ data: categories }, { data: types }] = supabase
    ? await Promise.all([
        supabase
          .from("violation_categories")
          .select("id, name, description, sort_order, is_active")
          .order("sort_order", { ascending: true })
          .order("name", { ascending: true }),
        supabase
          .from("violation_types")
          .select("id, category_id, code, name, points, description, is_active")
          .order("code", { ascending: true }),
      ])
    : [{ data: [] }, { data: [] }];

  return (
    <AppShell profile={ctx.profile}>
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Pengaturan Tata Tertib
          </h1>
          <p className="mt-1 text-xs text-slate-600">
            Kelola kategori pelanggaran dan daftar jenis pelanggaran beserta
            bobot poinnya. Perubahan poin berlaku hanya untuk pencatatan baru.
          </p>
        </div>

        <SettingsNav />

        <ViolationsSettingsClient
          initialCategories={(categories as ViolationCategory[]) ?? []}
          initialTypes={(types as ViolationType[]) ?? []}
        />
      </div>
    </AppShell>
  );
}
