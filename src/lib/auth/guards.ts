import { NextResponse } from "next/server";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getAuthenticatedContext } from "@/lib/auth/session";
import { isAppRole } from "@/lib/auth/roles";
import type { AppRole, Profile } from "@/types/database";

export async function requireRolePage(allowedRoles: AppRole[]) {
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    redirect("/login");
  }
  if (
    !ctx.profile ||
    !ctx.profile.is_active ||
    !isAppRole(ctx.profile.role) ||
    !allowedRoles.includes(ctx.profile.role)
  ) {
    redirect("/dashboard");
  }
  return { ...ctx, profile: ctx.profile };
}

export type ApiRoleResult =
  | {
      ok: true;
      supabase: NonNullable<Awaited<ReturnType<typeof createSupabaseServerClient>>>;
      userId: string;
      profile: Profile;
    }
  | { ok: false; response: NextResponse };

export async function requireApiRole(
  allowedRoles: AppRole[]
): Promise<ApiRoleResult> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Supabase belum dikonfigurasi" },
        { status: 500 }
      ),
    };
  }

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, full_name, role, email, is_active, created_at, updated_at")
    .eq("id", user.id)
    .maybeSingle();

  const typedProfile = profile as Profile | null;
  if (
    !typedProfile ||
    !typedProfile.is_active ||
    !isAppRole(typedProfile.role) ||
    !allowedRoles.includes(typedProfile.role)
  ) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
    };
  }

  return {
    ok: true,
    supabase,
    userId: user.id,
    profile: typedProfile,
  };
}
