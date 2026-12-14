"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Camera,
  CheckCircle2,
  Image as ImageIcon,
  Search,
  Send,
  AlertTriangle,
  X,
} from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { compressImageForEvidence } from "@/lib/utils/image-compress";
import type {
  AcademicPeriod,
  ViolationCategory,
  ViolationRecordItem,
  ViolationType,
} from "@/types/database";

const QrScannerModal = dynamic(
  () => import("./qr-scanner-modal").then((m) => m.QrScannerModal),
  { ssr: false }
);

interface LookupStudent {
  id: string;
  nis: string;
  full_name: string;
  class_id: string;
  classes?: { name: string } | null;
  guru_wali?: { full_name: string } | null;
  active_points: number;
}

export function RecordClient({
  activePeriod,
  categories,
  violationTypes,
  initialRecords,
}: {
  activePeriod: AcademicPeriod | null;
  categories: ViolationCategory[];
  violationTypes: ViolationType[];
  initialRecords: ViolationRecordItem[];
}) {
  // Pencarian siswa + QR
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<LookupStudent[]>([]);
  const [selectedStudent, setSelectedStudent] = useState<LookupStudent | null>(
    null
  );
  const [showQrModal, setShowQrModal] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  // Pilihan pelanggaran
  const [selectedCatId, setSelectedCatId] = useState<string>("all");
  const [typeSearch, setTypeSearch] = useState("");
  const [selectedTypeId, setSelectedTypeId] = useState<string>(
    violationTypes[0]?.id ?? ""
  );
  const [notes, setNotes] = useState("");
  const [evidenceFile, setEvidenceFile] = useState<File | null>(null);

  // Submit & Feedback
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState<{
    type: "ok" | "err";
    text: string;
    spWarning?: string;
  } | null>(null);

  // Riwayat & Preview Bukti
  const [records, setRecords] = useState<ViolationRecordItem[]>(initialRecords);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(initialRecords.length >= 15);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  // Debounced search (250ms) dengan AbortController
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      return;
    }

    const timer = setTimeout(async () => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setSearching(true);

      try {
        const res = await fetch(
          `/api/students/lookup?q=${encodeURIComponent(trimmed)}`,
          { signal: controller.signal }
        );
        if (res.ok) {
          const json = await res.json();
          setResults(json.students ?? []);
        }
      } catch {
        // Aborted
      } finally {
        setSearching(false);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [query]);

  async function handleQrDetected(token: string) {
    setShowQrModal(false);
    setToast(null);
    const res = await fetch(
      `/api/students/lookup?qrToken=${encodeURIComponent(token)}`
    );
    const json = await res.json();
    const match = (json.students ?? [])[0] as LookupStudent | undefined;
    if (!match) {
      setToast({
        type: "err",
        text: "QR kartu pelajar tidak dikenali atau siswa tidak aktif.",
      });
      return;
    }
    setSelectedStudent(match);
    setQuery("");
    setResults([]);
  }

  const filteredTypes = useMemo(() => {
    const q = typeSearch.trim().toLowerCase();
    return violationTypes.filter((t) => {
      if (selectedCatId !== "all" && t.category_id !== selectedCatId) {
        return false;
      }
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) || t.code.toLowerCase().includes(q)
      );
    });
  }, [violationTypes, selectedCatId, typeSearch]);

  const selectedType = violationTypes.find((t) => t.id === selectedTypeId);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedStudent || !selectedTypeId || !activePeriod || submitting) {
      return;
    }

    setSubmitting(true);
    setToast(null);
    try {
      let evidencePath: string | null = null;
      if (evidenceFile) {
        const compressed = await compressImageForEvidence(evidenceFile);
        const supabase = createSupabaseBrowserClient();
        const ext = compressed.type === "image/png" ? "png" : "webp";
        const path = `${activePeriod.id}/${selectedStudent.id}/${crypto.randomUUID()}.${ext}`;

        const { error: uploadErr } = await supabase.storage
          .from("violation-evidences")
          .upload(path, compressed, {
            contentType: compressed.type,
            upsert: false,
          });

        if (uploadErr) {
          setToast({
            type: "err",
            text: `Gagal unggah foto bukti: ${uploadErr.message}`,
          });
          return;
        }
        evidencePath = path;
      }

      const clientRequestId = crypto.randomUUID();
      const res = await fetch("/api/violations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          client_request_id: clientRequestId,
          student_id: selectedStudent.id,
          violation_type_id: selectedTypeId,
          notes: notes.trim() || null,
          evidence_path: evidencePath,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setToast({ type: "err", text: json.error ?? "Gagal menyimpan data" });
        return;
      }

      const spWarning = json.latestPendingSp
        ? `Siswa mencapai ${json.totalPoints} poin — status SP${json.latestPendingSp.sp_level} menunggu review Guru BK.`
        : undefined;

      setRecords((prev) => [json.record, ...prev]);
      setToast({
        type: "ok",
        text: `Pelanggaran untuk ${selectedStudent.full_name} (+${json.record.points_snapshot} poin) berhasil dicatat.`,
        spWarning,
      });

      // Reset cepat untuk input siswa berikutnya
      setSelectedStudent(null);
      setQuery("");
      setNotes("");
      setEvidenceFile(null);
    } catch (err) {
      setToast({
        type: "err",
        text: err instanceof Error ? err.message : "Terjadi kesalahan sistem",
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function openEvidence(recordId: string) {
    const res = await fetch(`/api/evidence/signed-url?recordId=${recordId}`);
    const json = await res.json();
    if (res.ok && json.signedUrl) {
      setPreviewUrl(json.signedUrl);
    } else {
      setToast({
        type: "err",
        text: json.error ?? "Gagal membuka foto bukti",
      });
    }
  }

  async function loadMore() {
    if (loadingMore || records.length === 0) return;
    setLoadingMore(true);
    try {
      const cursor = records[records.length - 1].occurred_at;
      const res = await fetch(
        `/api/violations?cursorOccurredAt=${encodeURIComponent(cursor)}&limit=15`
      );
      const json = await res.json();
      if (res.ok) {
        setRecords((prev) => [...prev, ...(json.items ?? [])]);
        setHasMore(Boolean(json.nextCursor));
      }
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Catat Pelanggaran Cepat
          </h1>
          <p className="text-xs text-slate-600">
            Periode Aktif:{" "}
            <strong>{activePeriod?.name ?? "Belum diatur Admin"}</strong>
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowQrModal(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-slate-800"
        >
          <Camera className="h-4 w-4" />
          Scan QR Kartu Pelajar
        </button>
      </div>

      {toast && (
        <div
          className={`space-y-1 rounded-xl border px-4 py-3 text-xs ${
            toast.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          <p className="flex items-center gap-1.5 font-semibold">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {toast.text}
          </p>
          {toast.spWarning && (
            <p className="flex items-center gap-1.5 font-semibold text-amber-800">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
              {toast.spWarning}
            </p>
          )}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="grid gap-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:grid-cols-12"
      >
        {/* Langkah 1: Pilih Siswa */}
        <div className="space-y-3 lg:col-span-5">
          <label className="block text-xs font-bold text-slate-900">
            1. Cari Siswa (Nama / NIS)
          </label>
          <div className="relative">
            <Search className="absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Ketik minimal 2 huruf nama atau NIS..."
              className="w-full rounded-xl border border-slate-300 py-2.5 pr-3 pl-9 text-xs focus:border-indigo-500 focus:outline-none"
            />
          </div>

          {searching && (
            <p className="text-[11px] text-slate-500">Mencari siswa...</p>
          )}

          {results.length > 0 && !selectedStudent && (
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white shadow-sm">
              {results.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    setSelectedStudent(s);
                    setResults([]);
                    setQuery("");
                  }}
                  className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-xs hover:bg-indigo-50"
                >
                  <div>
                    <p className="font-bold text-slate-900">{s.full_name}</p>
                    <p className="text-[11px] text-slate-500">
                      NIS {s.nis} • {s.classes?.name ?? "-"}
                    </p>
                  </div>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                    {s.active_points} poin
                  </span>
                </button>
              ))}
            </div>
          )}

          {selectedStudent && (
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-bold text-slate-900">
                    {selectedStudent.full_name}
                  </p>
                  <p className="text-xs text-slate-600">
                    NIS {selectedStudent.nis} • Kelas{" "}
                    {selectedStudent.classes?.name ?? "-"}
                  </p>
                  {selectedStudent.guru_wali?.full_name && (
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      Guru Wali: {selectedStudent.guru_wali.full_name}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedStudent(null)}
                  className="rounded-lg p-1 text-slate-500 hover:bg-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="mt-2 inline-flex rounded-full bg-white px-2.5 py-0.5 text-xs font-bold text-indigo-700">
                Akumulasi Semester Ini: {selectedStudent.active_points} poin
              </p>
            </div>
          )}

          <div className="pt-2">
            <label className="mb-1.5 block text-xs font-bold text-slate-900">
              Foto Bukti (Opsional — Kompresi Otomatis)
            </label>
            <label className="flex cursor-pointer items-center justify-between rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600 hover:bg-slate-100">
              <span className="flex items-center gap-2 truncate">
                <ImageIcon className="h-4 w-4 shrink-0 text-slate-500" />
                {evidenceFile ? evidenceFile.name : "Pilih atau ambil foto bukti"}
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => setEvidenceFile(e.target.files?.[0] ?? null)}
                className="hidden"
              />
            </label>
          </div>
        </div>

        {/* Langkah 2: Pilih Jenis Pelanggaran & Catatan */}
        <div className="space-y-3 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-bold text-slate-900">
              2. Pilih Jenis Pelanggaran
            </label>
            {selectedType && (
              <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-bold text-rose-700">
                Bobot: +{selectedType.points} poin
              </span>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedCatId("all")}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                selectedCatId === "all"
                  ? "bg-indigo-600 text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              Semua
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCatId(cat.id)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                  selectedCatId === cat.id
                    ? "bg-indigo-600 text-white"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>

          <input
            type="text"
            value={typeSearch}
            onChange={(e) => setTypeSearch(e.target.value)}
            placeholder="Filter cepat kode atau nama pelanggaran..."
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
          />

          <div className="max-h-48 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200">
            {filteredTypes.length === 0 ? (
              <p className="p-3 text-xs text-slate-500">
                Belum ada jenis pelanggaran aktif. Admin dapat menambahkannya di
                menu Pengaturan.
              </p>
            ) : (
              filteredTypes.map((t) => {
                const active = t.id === selectedTypeId;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedTypeId(t.id)}
                    className={`flex w-full items-center justify-between px-3 py-2 text-left text-xs transition ${
                      active ? "bg-indigo-50" : "hover:bg-slate-50"
                    }`}
                  >
                    <span className="font-medium text-slate-900">
                      <span className="mr-2 font-mono text-[11px] text-slate-500">
                        {t.code}
                      </span>
                      {t.name}
                    </span>
                    <span className="ml-2 shrink-0 rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-700">
                      +{t.points}
                    </span>
                  </button>
                );
              })
            )}
          </div>

          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Catatan kronologi singkat (opsional)"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
          />

          <button
            type="submit"
            disabled={
              !selectedStudent || !selectedTypeId || !activePeriod || submitting
            }
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            {submitting ? "Menyimpan..." : "Simpan Catatan Pelanggaran"}
          </button>
        </div>
      </form>

      {/* Riwayat Pencatatan Terbaru */}
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <h2 className="text-sm font-bold text-slate-900">
          Riwayat Pencatatan Terbaru (Sesuai Hak Akses Anda)
        </h2>
        <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
          {records.length === 0 ? (
            <p className="p-4 text-xs text-slate-500">
              Belum ada catatan pelanggaran.
            </p>
          ) : (
            records.map((r) => (
              <div
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-3 p-3.5 text-xs"
              >
                <div className="space-y-0.5">
                  <p className="font-bold text-slate-900">
                    {r.student?.full_name ?? "-"}{" "}
                    <span className="font-normal text-slate-500">
                      ({r.student?.classes?.name ?? "-"})
                    </span>
                  </p>
                  <p className="text-slate-700">
                    <span className="mr-1.5 font-mono text-[11px] text-slate-500">
                      {r.violation_type?.code}
                    </span>
                    {r.violation_type?.name}
                    {r.notes ? ` — "${r.notes}"` : ""}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Dicatat oleh {r.recorder?.full_name ?? "Guru"} •{" "}
                    {new Date(r.occurred_at).toLocaleString("id-ID")}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-rose-50 px-2.5 py-0.5 font-bold text-rose-700">
                    +{r.points_snapshot} poin
                  </span>
                  {r.evidence_path && (
                    <button
                      type="button"
                      onClick={() => openEvidence(r.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      <ImageIcon className="h-3.5 w-3.5" />
                      Bukti
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        {hasMore && (
          <div className="flex justify-center pt-2">
            <button
              type="button"
              disabled={loadingMore}
              onClick={loadMore}
              className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
            >
              {loadingMore ? "Memuat..." : "Muat Lebih Banyak"}
            </button>
          </div>
        )}
      </section>

      {showQrModal && (
        <QrScannerModal
          onDetected={handleQrDetected}
          onClose={() => setShowQrModal(false)}
        />
      )}

      {previewUrl && (
        <div
          onClick={() => setPreviewUrl(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/75 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-lg rounded-2xl bg-white p-4 shadow-xl"
          >
            <div className="mb-2 flex items-center justify-between">
              <p className="text-xs font-bold text-slate-900">
                Foto Bukti Pelanggaran (Tautan Aman 5 Menit)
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
