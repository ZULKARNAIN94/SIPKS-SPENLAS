import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { requireApiRole } from "@/lib/auth/guards";
import { callGasBridge } from "@/lib/gas/client";

export async function POST() {
  const auth = await requireApiRole(["admin"]);
  if (!auth.ok) return auth.response;

  const idemKey = `ping-${crypto.randomUUID()}`;
  const result = await callGasBridge<{ status: string; timestamp: number }>(
    { action: "ping" },
    idemKey,
    12_000
  );

  if (!result.ok) {
    return NextResponse.json(
      { ok: false, code: result.code, error: result.message },
      { status: result.status }
    );
  }

  return NextResponse.json({ ok: true, data: result.data });
}
