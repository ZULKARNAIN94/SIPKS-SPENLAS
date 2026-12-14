import { createSupabaseAdminClient } from "@/lib/supabase/admin";

/**
 * Resolve ONLY full_name (never email/role metadata) for staff IDs already
 * referenced inside RLS-authorized rows. Avoids exposing profiles table across roles.
 */
export async function resolveStaffDisplayNames(
  ids: (string | null | undefined)[]
): Promise<Map<string, string>> {
  const uniqueIds = Array.from(
    new Set(ids.filter((id): id is string => Boolean(id)))
  );
  const map = new Map<string, string>();
  if (uniqueIds.length === 0) return map;

  try {
    const admin = createSupabaseAdminClient();
    const { data } = await admin
      .from("profiles")
      .select("id, full_name")
      .in("id", uniqueIds);

    for (const row of data ?? []) {
      map.set(row.id, row.full_name);
    }
  } catch {
    // Jika service_role belum tersedia, kembalikan map kosong tanpa crash
  }

  return map;
}
