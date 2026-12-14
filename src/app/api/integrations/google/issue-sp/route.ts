import crypto from "node:crypto";
import { after, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiRole } from "@/lib/auth/guards";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { callGasBridge, getGasServerEnv } from "@/lib/gas/client";

const issueSpSchema = z.object({
  spCaseId: z.string().uuid(),
  letterNumber: z.string().trim().min(1).max(80),
  sendEmail: z.boolean().default(true),
  ccStaff: z.boolean().default(true),
});

interface GasIssueResult {
  gdriveFileId: string;
  gdrivePdfUrl: string;
  emailSent: boolean;
}

export async function GET(req: Request) {
  const auth = await requireApiRole(["admin", "guru_bk"]);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(req.url);
  const jobId = searchParams.get("jobId");
  const parsed = z.string().uuid().safeParse(jobId);
  if (!parsed.success) {
    return NextResponse.json({ error: "jobId tidak valid" }, { status: 400 });
  }

  const { data: job, error } = await auth.supabase
    .from("sync_jobs")
    .select(
      "id, status, attempts, last_error, target_sp_case_id, updated_at, sp_case:sp_cases(id, status, letter_number, gdrive_file_id, gdrive_pdf_url, issued_at)"
    )
    .eq("id", parsed.data)
    .maybeSingle();

  if (error || !job) {
    return NextResponse.json(
      { error: "Job sinkronisasi tidak ditemukan" },
      { status: 404 }
    );
  }

  return NextResponse.json({ job });
}

export async function POST(req: Request) {
  const auth = await requireApiRole(["admin", "guru_bk"]);
  if (!auth.ok) return auth.response;

  if (!getGasServerEnv()) {
    return NextResponse.json(
      {
        error:
          "GAS_WEBAPP_URL / GAS_HMAC_SECRET belum dikonfigurasi di server (.env.local / Vercel).",
      },
      { status: 503 }
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = issueSpSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Input tidak valid" },
      { status: 400 }
    );
  }

  const admin = createSupabaseAdminClient();
  const { data: spCase, error: caseErr } = await admin
    .from("sp_cases")
    .select(
      "id, student_id, academic_period_id, sp_level, total_points_at_trigger, status, letter_number, student:students(id, nis, full_name, guru_wali_id, parent_name, parent_email, classes(name, wali_kelas_id)), period:academic_periods(name)"
    )
    .eq("id", parsed.data.spCaseId)
    .maybeSingle();

  if (caseErr || !spCase) {
    return NextResponse.json(
      { error: "Kasus SP tidak ditemukan" },
      { status: 404 }
    );
  }

  const student = spCase.student as unknown as {
    id: string;
    nis: string;
    full_name: string;
    guru_wali_id: string | null;
    parent_name: string | null;
    parent_email: string | null;
    classes?: { name: string; wali_kelas_id: string | null } | null;
  } | null;

  const period = spCase.period as unknown as { name: string } | null;

  if (!student) {
    return NextResponse.json(
      { error: "Data siswa pada kasus SP tidak ditemukan" },
      { status: 404 }
    );
  }

  const [{ data: spRule }, { data: recentViolations }] = await Promise.all([
    admin
      .from("sp_rules")
      .select("title, gdocs_template_id")
      .eq("level", spCase.sp_level)
      .maybeSingle(),
    admin
      .from("violation_records")
      .select("occurred_at, points_snapshot, violation_type:violation_types(name)")
      .eq("student_id", spCase.student_id)
      .eq("academic_period_id", spCase.academic_period_id)
      .order("occurred_at", { ascending: false })
      .limit(20),
  ]);

  let ccEmails: string[] = [];
  if (parsed.data.ccStaff) {
    const staffIds = [
      student.classes?.wali_kelas_id,
      student.guru_wali_id,
      auth.userId,
    ].filter((id): id is string => Boolean(id));

    if (staffIds.length > 0) {
      const { data: staffRows } = await admin
        .from("profiles")
        .select("email")
        .in("id", Array.from(new Set(staffIds)))
        .eq("is_active", true);
      ccEmails = (staffRows ?? []).map((r) => r.email).filter(Boolean);
    }
  }

  const idemKey = crypto.randomUUID();
  const { data: syncJob, error: jobErr } = await admin
    .from("sync_jobs")
    .insert({
      idempotency_key: idemKey,
      job_type: "generate_sp_pdf",
      target_sp_case_id: spCase.id,
      status: "pending",
      attempts: 0,
    })
    .select("id, idempotency_key, status")
    .single();

  if (jobErr || !syncJob) {
    return NextResponse.json(
      { error: "Gagal membuat antrean sinkronisasi GAS" },
      { status: 500 }
    );
  }

  const gasPayload = {
    action: "issueSpDocumentAndEmail",
    gdocsTemplateId: spRule?.gdocs_template_id ?? null,
    spLevel: spCase.sp_level,
    spTitle: spRule?.title ?? `Surat Peringatan ${spCase.sp_level}`,
    letterNumber: parsed.data.letterNumber,
    periodName: period?.name ?? "-",
    totalPoints: spCase.total_points_at_trigger,
    studentName: student.full_name,
    nis: student.nis,
    className: student.classes?.name ?? "-",
    parentName: student.parent_name ?? "Orang Tua/Wali",
    parentEmail: student.parent_email ?? null,
    sendEmail: parsed.data.sendEmail,
    ccEmails,
    violations: (recentViolations ?? []).map((v) => {
      const vt = v.violation_type as unknown as { name: string } | null;
      return {
        date: new Date(v.occurred_at).toLocaleDateString("id-ID"),
        name: vt?.name ?? "Pelanggaran",
        points: v.points_snapshot,
      };
    }),
  };

  // Eksekusi non-blocking setelah respons 202 dikirim agar UX tetap instan
  after(async () => {
    await admin
      .from("sync_jobs")
      .update({
        status: "processing",
        attempts: 1,
        updated_at: new Date().toISOString(),
      })
      .eq("id", syncJob.id);

    const gasResult = await callGasBridge<GasIssueResult>(gasPayload, idemKey);

    if (!gasResult.ok) {
      const retryable =
        gasResult.status === 429 ||
        gasResult.status === 502 ||
        gasResult.status === 504;

      await admin
        .from("sync_jobs")
        .update({
          status: retryable ? "queued_retry" : "failed",
          last_error: `${gasResult.code}: ${gasResult.message}`.slice(0, 500),
          updated_at: new Date().toISOString(),
        })
        .eq("id", syncJob.id);
      return;
    }

    await Promise.all([
      admin
        .from("sp_cases")
        .update({
          status: "issued",
          letter_number: parsed.data.letterNumber,
          gdrive_file_id: gasResult.data.gdriveFileId,
          gdrive_pdf_url: gasResult.data.gdrivePdfUrl,
          issued_by: auth.userId,
          issued_at: new Date().toISOString(),
        })
        .eq("id", spCase.id),
      admin
        .from("sync_jobs")
        .update({
          status: "completed",
          last_error: null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", syncJob.id),
      admin.from("audit_logs").insert({
        actor_id: auth.userId,
        action: "issue_sp_via_gas",
        entity_type: "sp_cases",
        entity_id: spCase.id,
        metadata: {
          letter_number: parsed.data.letterNumber,
          gdrive_file_id: gasResult.data.gdriveFileId,
          email_sent: gasResult.data.emailSent,
        },
      }),
    ]);
  });

  return NextResponse.json(
    {
      accepted: true,
      jobId: syncJob.id,
      status: "pending",
    },
    { status: 202 }
  );
}
