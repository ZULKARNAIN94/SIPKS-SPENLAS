import { requireRolePage } from "@/lib/auth/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/app-shell";
import { SettingsNav } from "@/components/settings/settings-nav";
import { RulesSettingsClient } from "@/components/settings/rules-settings-client";
import type { AcademicPeriod, SpRule } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function SettingsRulesPage() {
  const ctx = await requireRolePage(["admin"]);
  const supabase = await createSupabaseServerClient();

  const [{ data: rules }, { data: periods }] = supabase
    ? await Promise.all([
        supabase
          .from("sp_rules")
          .select("id, level, title, min_points, gdocs_template_id, is_active")
          .order("level", { ascending: true }),
        supabase
          .from("academic_periods")
          .select("id, name, start_date, end_date, is_active")
          .order("start_date", { ascending: false }),
      ])
    : [{ data: [] }, { data: [] }];

  return (
    <AppShell profile={ctx.profile}>
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Ambang Batas SP & Periode Akademik
          </h1>
          <p className="mt-1 text-xs text-slate-600">
            Atur poin pemicu otomatis SP1, SP2, SP3 beserta ID template Google
            Docs dan kelola periode semester aktif.
          </p>
        </div>

        <SettingsNav />

        <RulesSettingsClient
          initialRules={(rules as SpRule[]) ?? []}
          initialPeriods={(periods as AcademicPeriod[]) ?? []}
        />
      </div>
    </AppShell>
  );
}
