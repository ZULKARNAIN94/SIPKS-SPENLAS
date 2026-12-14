"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ArrowLeft,
  Download,
  Printer,
  Image as ImageIcon,
  Lock,
  ExternalLink,
  X,
} from "lucide-react";
import { sanitizeCsvCell } from "@/lib/utils/csv";
import type { AcademicPeriod, SpRule, SpStatus } from "@/types/database";

interface DossierRecord {
  id: string;
  academic_period_id: string;
  points_snapshot: number;
  occurred_at: string;
  notes: string | null;
  evidence_path: string | null;
  recorder_name: string;
  code: string;
  violation_name: string;
  category_name: string;
}

interface DossierSpCase {
  id: string;
  academic_period_id: string;
  sp_level: 1 | 2 | 3;
  total_points_at_trigger: number;
  status: SpStatus;
  letter_number: string | null;
  gdrive_pdf_url: string | null;
  created_at: string;
}

interface DossierCounseling {
  id: string;
  session_date: string;
  summary: string;
  follow_up_plan: string | null;
  is_private_bk: boolean;
  counselor_name: string;
}

export function StudentDossierClient({
  student,
  periods,
  spRules,
  records,
  spCases,
  counselingLogs,
}: {
  student: {
    id: string;
    nis: string;
    full_name: string;
    class_name: string;
    wali_kelas_name: string;
    guru_wali_name: string;
  };
  periods: AcademicPeriod[];
  spRules: SpRule[];
  records: DossierRecord[];
  spCases: DossierSpCase[];
  counselingLogs: DossierCounseling[];
}) {
  const defaultPeriod =
    periods.find((p) => p.is_active)?.id ?? periods[0]?.id ?? "all";
  const [periodId, setPeriodId] = useState<string>(defaultPeriod);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const filteredRecords = useMemo(() => {
    if (periodId === "all") return records;
    return records.filter((r) => r.academic_period_id === periodId);
  }, [records, periodId]);

  const filteredCases = useMemo(() => {
    if (periodId === "all") return spCases;
    return spCases.filter((c) => c.academic_period_id === periodId);
  }, [spCases, periodId]);

  const totalPoints = useMemo(
    () => filteredRecords.reduce((acc, r) => acc + r.points_snapshot, 0),
    [filteredRecords]
  );

  const maxRulePoints = spRules[spRules.length - 1]?.min_points ?? 100;
  const progressPct = Math.min(100, Math.round((totalPoints / maxRulePoints) * 100));
  const selectedPeriodName =
    periodId === "all"
      ? "Semua Periode"
      : periods.find((p) => p.id === periodId)?.name ?? "-";

  function exportCsv() {
    const header = [
      "Tanggal",
      "NIS",
      "Nama Siswa",
      "Kelas",
      "Kode",
      "Kategori",
      "Jenis Pelanggaran",
      "Poin",
      "Catatan",
      "Pencatat",
    ];
    const rows = filteredRecords.map((r) => [
      new Date(r.occurred_at).toLocaleString("id-ID"),
      student.nis,
      student.full_name,
      student.class_name,
      r.code,
      r.category_name,
      r.violation_name,
      r.points_snapshot,
      r.notes ?? "",
      r.recorder_name,
    ]);
    const csv =
      "\uFEFF" +
      [header, ...rows]
        .map((row) => row.map(sanitizeCsvCell).join(","))
        .join("\r\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `rekap-kedisiplinan-${student.nis}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function openEvidence(recordId: string) {
    const res = await fetch(`/api/evidence/signed-url?recordId=${recordId}`);
    const json = await res.json();
    if (res.ok && json.signedUrl) {
      setPreviewUrl(json.signedUrl);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header cetak resmi (muncul saat Print/PDF) */}
      <div className="hidden border-b-2 border-slate-900 pb-4 print:block">
        <p className="text-xs font-semibold uppercase tracking-widest text-slate-600">
          Sistem Informasi Poin Kedisiplinan Siswa (SIPKS)
        </p>
        <h1 className="mt-1 text-xl font-bold text-slate-900">
          LAPORAN REKAP KEDISIPLINAN SISWA
        </h1>
        <p className="text-xs text-slate-600">
          Periode: {selectedPeriodName} • Dicetak pada{" "}
          {new Date().toLocaleDateString("id-ID")}
        </p>
      </div>

      {/* Bar Aksi Web */}
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Kembali
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={periodId}
            onChange={(e) => setPeriodId(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium"
          >
            <option value="all">Semua Periode</option>
            {periods.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
                {p.is_active ? " (Aktif)" : ""}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            <Printer className="h-3.5 w-3.5" />
            Cetak / Simpan PDF
          </button>
        </div>
      </div>

      {/* Identitas & Progress Poin */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs print:border-slate-300 print:shadow-none">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              {student.full_name}
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              NIS: <strong className="font-mono">{student.nis}</strong> • Kelas:{" "}
              <strong>{student.class_name}</strong>
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              Wali Kelas: {student.wali_kelas_name} • Guru Wali:{" "}
              {student.guru_wali_name}
            </p>
          </div>

          <div className="rounded-xl border border-rose-200 bg-rose-50 px-5 py-3 text-right">
            <p className="text-[11px] font-semibold text-rose-700">
              Akumulasi Poin ({selectedPeriodName})
            </p>
            <p className="text-2xl font-bold text-rose-900">
              {totalPoints} Poin
            </p>
          </div>
        </div>

        <div className="mt-5 space-y-2">
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full rounded-full transition-all ${
                progressPct >= 80
                  ? "bg-rose-600"
                  : progressPct >= 40
                    ? "bg-amber-500"
                    : "bg-indigo-600"
              }`}
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <div className="flex flex-wrap justify-between gap-2 text-[11px] text-slate-500">
            <span>0 poin</span>
            {spRules.map((r) => (
              <span
                key={r.id}
                className={
                  totalPoints >= r.min_points
                    ? "font-bold text-rose-700"
                    : "text-slate-500"
                }
              >
                SP{r.level}: {r.min_points} poin
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* Kasus SP */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs print:shadow-none">
        <h3 className="text-sm font-bold text-slate-900">
          Status Surat Peringatan (SP)
        </h3>
        {filteredCases.length === 0 ? (
          <p className="mt-2 text-xs text-slate-500">
            Tidak ada kasus SP pada periode ini.
          </p>
        ) : (
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            {filteredCases.map((c) => (
              <div
                key={c.id}
                className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900">
                    SP {c.sp_level}
                  </span>
                  <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                    {c.status}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-600">
                  Terpicu di {c.total_points_at_trigger} poin
                </p>
                {c.letter_number && (
                  <p className="text-[11px] text-slate-500">
                    No: {c.letter_number}
                  </p>
                )}
                {c.gdrive_pdf_url && (
                  <a
                    href={c.gdrive_pdf_url}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-700 hover:underline print:hidden"
                  >
                    Unduh PDF SP
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Riwayat Pelanggaran */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs print:shadow-none">
        <h3 className="text-sm font-bold text-slate-900">
          Riwayat Pelanggaran ({filteredRecords.length})
        </h3>
        <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] text-slate-600">
              <tr>
                <th className="px-3.5 py-2">Tanggal</th>
                <th className="px-3.5 py-2">Kategori</th>
                <th className="px-3.5 py-2">Pelanggaran</th>
                <th className="px-3.5 py-2">Poin</th>
                <th className="px-3.5 py-2">Pencatat</th>
                <th className="px-3.5 py-2 text-right print:hidden">Bukti</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRecords.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-6 text-center text-slate-500"
                  >
                    Tidak ada catatan pelanggaran pada periode ini.
                  </td>
                </tr>
              ) : (
                filteredRecords.map((r) => (
                  <tr key={r.id}>
                    <td className="px-3.5 py-2 whitespace-nowrap text-slate-600">
                      {new Date(r.occurred_at).toLocaleDateString("id-ID")}
                    </td>
                    <td className="px-3.5 py-2 text-slate-600">
                      {r.category_name}
                    </td>
                    <td className="px-3.5 py-2">
                      <p className="font-semibold text-slate-900">
                        <span className="mr-1.5 font-mono text-[11px] text-slate-500">
                          {r.code}
                        </span>
                        {r.violation_name}
                      </p>
                      {r.notes && (
                        <p className="text-[11px] text-slate-500">{r.notes}</p>
                      )}
                    </td>
                    <td className="px-3.5 py-2 font-bold text-rose-700">
                      +{r.points_snapshot}
                    </td>
                    <td className="px-3.5 py-2 text-slate-600">
                      {r.recorder_name}
                    </td>
                    <td className="px-3.5 py-2 text-right print:hidden">
                      {r.evidence_path && (
                        <button
                          type="button"
                          onClick={() => openEvidence(r.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          <ImageIcon className="h-3 w-3" />
                          Bukti
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Riwayat Pembinaan BK */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs print:shadow-none">
        <h3 className="text-sm font-bold text-slate-900">
          Riwayat Pembinaan & Konseling BK ({counselingLogs.length})
        </h3>
        {counselingLogs.length === 0 ? (
          <p className="mt-2 text-xs text-slate-500">
            Belum ada catatan pembinaan.
          </p>
        ) : (
          <div className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200">
            {counselingLogs.map((l) => (
              <div key={l.id} className="space-y-1 p-3.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-900">
                    Konselor: {l.counselor_name}
                  </span>
                  <div className="flex items-center gap-2">
                    {l.is_private_bk && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-900 px-2 py-0.5 text-[10px] font-semibold text-white">
                        <Lock className="h-3 w-3" />
                        Privat BK
                      </span>
                    )}
                    <span className="text-[11px] text-slate-400">
                      {new Date(l.session_date).toLocaleDateString("id-ID")}
                    </span>
                  </div>
                </div>
                <p className="text-slate-700">{l.summary}</p>
                {l.follow_up_plan && (
                  <p className="text-[11px] text-indigo-700">
                    Tindak lanjut: {l.follow_up_plan}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {previewUrl && (
        <div
          onClick={() => setPreviewUrl(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/75 p-4 print:hidden"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-lg rounded-2xl bg-white p-4 shadow-xl"
          >
            <div className="mb-2 flex items-center justify-between">
              <p className="text-xs font-bold text-slate-900">
                Foto Bukti Pelanggaran
              </p>
              <button
                type="button"
                onClick={() => setPreviewUrl(null)}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewUrl}
              alt="Foto bukti pelanggaran"
              className="max-h-[70vh] w-full rounded-xl object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
}
