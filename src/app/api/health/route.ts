import { NextResponse } from "next/server";
import { getPublicSupabaseEnv } from "@/lib/env";

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "sipks-web",
    supabaseConfigured: Boolean(getPublicSupabaseEnv()),
    timestamp: new Date().toISOString(),
  });
}
