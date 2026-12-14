import { createClient } from "@supabase/supabase-js";
import {
  getRequiredPublicSupabaseEnv,
  getServerServiceRoleKey,
} from "@/lib/env";

/**
 * Server-only Supabase client using service_role.
 * Bypass RLS — HANYA digunakan pada Route Handler BFF tepercaya setelah verifikasi peran.
 */
export function createSupabaseAdminClient() {
  if (typeof window !== "undefined") {
    throw new Error("createSupabaseAdminClient cannot be called in the browser");
  }

  const { supabaseUrl } = getRequiredPublicSupabaseEnv();
  const serviceRoleKey = getServerServiceRoleKey();

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
