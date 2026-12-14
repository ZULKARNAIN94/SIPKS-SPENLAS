"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  FileWarning,
  MessageSquareHeart,
  Lock,
  ExternalLink,
  CheckCircle2,
  Plus,
  Send,
  RefreshCw,
} from "lucide-react";
import type { SpStatus, SyncJobStatus } from "@/types/database";

export interface SpCaseRow {
  id: string;
  student_id: string;
  academic_period_id: string;
  sp_level: 1 | 2 | 3;
  total_points_at_trigger: number;
  status: SpStatus;
  letter_number: string | null;
  gdrive_file_id: string | null;
  gdrive_pdf_url: string | null;
  issued_by: string | null;
  issued_at: string | null;
  created_at: string;
  issuer_name: string | null;
  latest_sync_status?: SyncJobStatus | null;
  latest_sync_error?: string | null;
  student?: {
    id: string;
    nis: string;
    full_name: string;
    classes?: { name: string } | null;
  } | null;
  period?: { name: string } | null;
}

export interface CounselingRow {
  id: string;
  student_id: string;
  sp_case_id: string | null;
  counselor_id: string;
  session_date: string;
  summary: string;
  follow_up_plan: string | null;
  is_private_bk: boolean;
  created_at: string;
  counselor_name: string;
  student?: {
    id: string;
    nis: string;
    full_name: string;
    classes?: { name: string } | null;
  } | null;
}

const STATUS_BADGE: Record<SpStatus, { label: string; cls: string }> = {
  pending_review: {
    label: "Menunggu Review BK",
    cls: "bg-amber-50 text-amber-800 border-amber-200",
  },
  issued: {
    label: "SP Diterbitkan",
    cls: "bg-rose-50 text-rose-800 border-rose-200",
  },
  resolved: {
    label: "Selesai / Dibina",
    cls: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
};

export function CasesClient({
  canManage,
  initialCases,
  initialLogs,
  students,
}: {
  canManage: boolean;
  initialCases: SpCaseRow[];
  initialLogs: CounselingRow[];
  students: {
    id: string;
    nis: string;
    full_name: string;
    classes?: { name: string } | null;
  }[];
}) {
  const [cases, setCases] = useState(initialCases);
  const [logs, setLogs] = useState(initialLogs);
  const [statusFilter, setStatusFilter] = useState<string>("all");

  // Edit SP Case inline state
  const [editingCaseId, setEditingCaseId] = useState<string | null>(null);
  const [editStatus, setEditStatus] = useState<SpStatus>("issued");
  const [editLetterNo, setEditLetterNo] = useState("");
  const [editSendEmail, setEditSendEmail] = useState(true);
  const [savingCase, setSavingCase] = useState(false);
  const [issuingGasId, setIssuingGasId] = useState<string | null>(null);
  const pollTimersRef = useRef<number[]>([]);

  useEffect(() => {
    const timers = pollTimersRef.current;
    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  // Form Counseling Log baru
  const [cStudentId, setCStudentId] = useState(students[0]?.id ?? "");
  const [cSpCaseId, setCSpCaseId] = useState("");
  const [cSummary, setCSummary] = useState("");
  const [cFollowUp, setCFollowUp] = useState("");
  const [cPrivate, setCPrivate] = useState(false);
  const [savingLog, setSavingLog] = useState(false);

  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  const filteredCases = useMemo(() => {
    if (statusFilter === "all") return cases;
    return cases.filter((c) => c.status === statusFilter);
  }, [cases, statusFilter]);

  async function saveCaseUpdate(caseId: string) {
    if (savingCase) return;
    setSavingCase(true);
    setMsg(null);
    try {
      const res = await fetch("/api/cases", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: caseId,
          status: editStatus,
          letter_number: editLetterNo.trim() || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setMsg({ type: "err", text: json.error ?? "Gagal memperbarui kasus" });
        return;
      }
      setCases((prev) =>
        prev.map((c) => (c.id === caseId ? { ...c, ...json.data } : c))
      );
      setEditingCaseId(null);
      setMsg({ type: "ok", text: "Status kasus SP diperbarui." });
    } finally {
      setSavingCase(false);
    }
  }

  function pollSyncJob(jobId: string, caseId: string, attempt = 0) {
    if (attempt >= 12) return;
    const timerId = window.setTimeout(async () => {
      try {
        const res = await fetch(`/api/integrations/google/issue-sp?jobId=${jobId}`);
        if (!res.ok) return;
        const json = await res.json();
        const job = json.job as {
          status: SyncJobStatus;
          last_error: string | null;
          sp_case?: {
            status: SpStatus;
            letter_number: string | null;
            gdrive_file_id: string | null;
            gdrive_pdf_url: string | null;
          } | null;
        };

        setCases((prev) =>
          prev.map((c) =>
            c.id === caseId
              ? {
                  ...c,
                  ...(job.sp_case ?? {}),
                  latest_sync_status: job.status,
                  latest_sync_error: job.last_error,
                }
              : c
          )
        );

        if (job.status === "pending" || job.status === "processing") {
          pollSyncJob(jobId, caseId, attempt + 1);
        } else if (job.status === "completed") {
          setMsg({
            type: "ok",
            text: "PDF Surat Peringatan berhasil dibuat di Google Drive & email notifikasi diproses.",
          });
        } else {
          setMsg({
            type: "err",
            text: `Sinkronisasi GAS berhenti (${job.status}): ${job.last_error ?? "Silakan coba ulang."}`,
          });
        }
      } catch {
        // Ignore transient network poll glitch
      }
    }, 2500);
    pollTimersRef.current.push(timerId);
  }

  async function issueSpViaGas(spCase: SpCaseRow) {
    if (issuingGasId) return;
    const letterNo =
      editLetterNo.trim() ||
      spCase.letter_number ||
      `421/SP${spCase.sp_level}/${new Date().getFullYear()}`;

    setIssuingGasId(spCase.id);
    setMsg(null);
    try {
      const res = await fetch("/api/integrations/google/issue-sp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          spCaseId: spCase.id,
          letterNumber: letterNo,
          sendEmail: editSendEmail,
          ccStaff: true,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setMsg({ type: "err", text: json.error ?? "Gagal memulai proses GAS" });
        return;
      }

      setCases((prev) =>
        prev.map((c) =>
          c.id === spCase.id
            ? { ...c, latest_sync_status: "pending", latest_sync_error: null }
            : c
        )
      );
      setEditingCaseId(null);
      setMsg({
        type: "ok",
        text: "Antrean pembuatan PDF SP & pengiriman email via Google Workspace dimulai di latar belakang...",
      });
      pollSyncJob(json.jobId, spCase.id, 0);
    } finally {
      setIssuingGasId(null);
    }
  }

  async function handleCreateLog(e: React.FormEvent) {
    e.preventDefault();
    if (!cStudentId || !cSummary.trim() || savingLog) return;
    setSavingLog(true);
    setMsg(null);
    try {
      const res = await fetch("/api/counseling", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          student_id: cStudentId,
          sp_case_id: cSpCaseId || null,
          summary: cSummary.trim(),
          follow_up_plan: cFollowUp.trim() || null,
          is_private_bk: cPrivate,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setMsg({ type: "err", text: json.error ?? "Gagal mencatat konseling" });
        return;
      }
      const st = students.find((s) => s.id === cStudentId) ?? null;
      setLogs((prev) => [{ ...json.data, student: st }, ...prev]);
      setCSummary("");
      setCFollowUp("");
      setCPrivate(false);
      setCSpCaseId("");
      setMsg({ type: "ok", text: "Riwayat pembinaan BK tersimpan." });
    } finally {
      setSavingLog(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">
          Kasus Surat Peringatan (SP) & Pembinaan BK
        </h1>
        <p className="mt-1 text-xs text-slate-600">
          Pemantauan eskalasi SP1–SP3 otomatis dan riwayat konseling siswa
          sesuai hak akses peran Anda.
        </p>
      </div>

      {msg && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-xs font-medium ${
            msg.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {msg.text}
        </div>
      )}

      {/* Bagian Kasus SP */}
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <FileWarning className="h-4 w-4 text-amber-600" />
            Daftar Kasus SP ({filteredCases.length})
          </h2>

          <div className="flex flex-wrap gap-1.5">
            {[
              { id: "all", label: "Semua" },
              { id: "pending_review", label: "Menunggu Review" },
              { id: "issued", label: "Diterbitkan" },
              { id: "resolved", label: "Selesai" },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                  statusFilter === tab.id
                    ? "bg-indigo-600 text-white"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
          {filteredCases.length === 0 ? (
            <p className="p-4 text-xs text-slate-500">
              Belum ada kasus SP pada filter ini.
            </p>
          ) : (
            filteredCases.map((c) => {
              const badge = STATUS_BADGE[c.status];
              const isEditing = editingCaseId === c.id;
              return (
                <div key={c.id} className="space-y-2 p-4 text-xs">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md bg-slate-900 px-2 py-0.5 text-[11px] font-bold text-white">
                          SP {c.sp_level}
                        </span>
                        <Link
                          href={`/students/${c.student_id}`}
                          className="font-bold text-slate-900 hover:text-indigo-600 hover:underline"
                        >
                          {c.student?.full_name ?? "Siswa"}
                        </Link>
                        <span className="text-slate-500">
                          NIS {c.student?.nis ?? "-"} •{" "}
                          {c.student?.classes?.name ?? "-"}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-500">
                        Periode: {c.period?.name ?? "-"} • Terpicu di{" "}
                        <strong>{c.total_points_at_trigger} poin</strong>
                        {c.letter_number ? ` • No. Surat: ${c.letter_number}` : ""}
                        {c.issuer_name ? ` • Oleh: ${c.issuer_name}` : ""}
                      </p>
                      {(c.latest_sync_status === "pending" ||
                        c.latest_sync_status === "processing") && (
                        <p className="mt-1 inline-flex items-center gap-1 rounded bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700">
                          <RefreshCw className="h-3 w-3 animate-spin" />
                          Menunggu sinkronisasi PDF/Email via Google Workspace...
                        </p>
                      )}
                      {(c.latest_sync_status === "queued_retry" ||
                        c.latest_sync_status === "failed") && (
                        <p className="mt-1 text-[11px] text-rose-700">
                          GAS Sync ({c.latest_sync_status}):{" "}
                          {c.latest_sync_error ?? "Gagal menghubungi GAS"}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badge.cls}`}
                      >
                        {badge.label}
                      </span>
                      {c.gdrive_pdf_url && (
                        <a
                          href={c.gdrive_pdf_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100"
                        >
                          PDF SP
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                      {canManage && !isEditing && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCaseId(c.id);
                            setEditStatus(c.status);
                            setEditLetterNo(c.letter_number ?? "");
                          }}
                          className="rounded-lg border border-slate-300 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          Tindak Lanjut
                        </button>
                      )}
                    </div>
                  </div>

                  {isEditing && canManage && (
                    <div className="space-y-2.5 rounded-xl bg-slate-50 p-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={editStatus}
                          onChange={(e) => setEditStatus(e.target.value as SpStatus)}
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        >
                          <option value="pending_review">Menunggu Review BK</option>
                          <option value="issued">SP Diterbitkan</option>
                          <option value="resolved">Selesai / Dibina</option>
                        </select>
                        <input
                          type="text"
                          value={editLetterNo}
                          onChange={(e) => setEditLetterNo(e.target.value)}
                          placeholder="Nomor Surat (misal: 421/SP1/XII/2026)"
                          className="min-w-56 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                        />
                        <button
                          type="button"
                          disabled={savingCase}
                          onClick={() => saveCaseUpdate(c.id)}
                          className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                        >
                          {savingCase ? "Menyimpan..." : "Simpan Status"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingCaseId(null)}
                          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
                        >
                          Batal
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2.5">
                        <label className="flex items-center gap-2 text-[11px] text-slate-700">
                          <input
                            type="checkbox"
                            checked={editSendEmail}
                            onChange={(e) => setEditSendEmail(e.target.checked)}
                          />
                          Kirim email lampiran PDF ke Orang Tua &amp; CC Wali/BK via Gmail Workspace
                        </label>
                        <button
                          type="button"
                          disabled={issuingGasId === c.id}
                          onClick={() => issueSpViaGas(c)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                        >
                          <Send className="h-3.5 w-3.5" />
                          {issuingGasId === c.id
                            ? "Mengirim..."
                            : "Terbitkan PDF & Email (GAS)"}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Bagian Riwayat Pembinaan & Konseling BK */}
      <section className="grid gap-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:grid-cols-12">
        <div className={`space-y-3 ${canManage ? "lg:col-span-7" : "lg:col-span-12"}`}>
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <MessageSquareHeart className="h-4 w-4 text-emerald-600" />
            Riwayat Pembinaan & Konseling BK ({logs.length})
          </h2>

          <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
            {logs.length === 0 ? (
              <p className="p-4 text-xs text-slate-500">
                Belum ada riwayat pembinaan BK yang tersedia untuk peran Anda.
              </p>
            ) : (
              logs.map((log) => (
                <div key={log.id} className="space-y-1 p-3.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Link
                      href={`/students/${log.student_id}`}
                      className="font-bold text-slate-900 hover:text-indigo-600 hover:underline"
                    >
                      {log.student?.full_name ?? "Siswa"}{" "}
                      <span className="font-normal text-slate-500">
                        ({log.student?.classes?.name ?? "-"})
                      </span>
                    </Link>
                    <div className="flex items-center gap-2">
                      {log.is_private_bk && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-900 px-2 py-0.5 text-[10px] font-semibold text-white">
                          <Lock className="h-3 w-3" />
                          Privat BK
                        </span>
                      )}
                      <span className="text-[11px] text-slate-400">
                        {new Date(log.session_date).toLocaleDateString("id-ID")}
                      </span>
                    </div>
                  </div>
                  <p className="leading-relaxed text-slate-700">{log.summary}</p>
                  {log.follow_up_plan && (
                    <p className="text-[11px] text-indigo-700">
                      Tindak lanjut: {log.follow_up_plan}
                    </p>
                  )}
                  <p className="text-[11px] text-slate-400">
                    Konselor: {log.counselor_name}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>

        {canManage && (
          <form
            onSubmit={handleCreateLog}
            className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 lg:col-span-5"
          >
            <h3 className="text-xs font-bold text-slate-900">
              Catat Sesi Pembinaan / Konseling BK
            </h3>

            <select
              required
              value={cStudentId}
              onChange={(e) => {
                setCStudentId(e.target.value);
                setCSpCaseId("");
              }}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
            >
              <option value="">-- Pilih Siswa --</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.full_name} ({s.classes?.name ?? s.nis})
                </option>
              ))}
            </select>

            <select
              value={cSpCaseId}
              onChange={(e) => setCSpCaseId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
            >
              <option value="">-- Kaitkan dengan Kasus SP (opsional) --</option>
              {cases
                .filter((c) => c.student_id === cStudentId)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    SP {c.sp_level} ({c.total_points_at_trigger} poin)
                  </option>
                ))}
            </select>

            <textarea
              required
              rows={3}
              value={cSummary}
              onChange={(e) => setCSummary(e.target.value)}
              placeholder="Ringkasan hasil konseling / pembinaan..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
            />

            <input
              type="text"
              value={cFollowUp}
              onChange={(e) => setCFollowUp(e.target.value)}
              placeholder="Rencana tindak lanjut / komitmen siswa (opsional)"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
            />

            <label className="flex items-start gap-2 rounded-lg border border-slate-200 bg-white p-2.5 text-[11px] text-slate-700">
              <input
                type="checkbox"
                checked={cPrivate}
                onChange={(e) => setCPrivate(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                <strong>Catatan Privat BK</strong> — hanya dapat dibaca oleh
                Guru BK dan Admin (tersembunyi dari Orang Tua/Siswa & Wali).
              </span>
            </label>

            <button
              type="submit"
              disabled={savingLog || !cStudentId}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              <Plus className="h-3.5 w-3.5" />
              {savingLog ? "Menyimpan..." : "Simpan Catatan BK"}
            </button>
          </form>
        )}
      </section>
    </div>
  );
}
