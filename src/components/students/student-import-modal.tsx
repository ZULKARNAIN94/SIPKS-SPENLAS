"use client";

import { useState } from "react";
import { Upload, X, Download, AlertCircle, CheckCircle2 } from "lucide-react";
import { parseCsvRows, sanitizeCsvCell } from "@/lib/utils/csv";

interface ParsedStudentImportRow {
  nis: string;
  full_name: string;
  class_name: string;
  guru_wali_email: string;
  parent_name: string;
  parent_email: string;
}

export function StudentImportModal({
  onClose,
  onImported,
}: {
  onClose: () => void;
  onImported: () => void;
}) {
  const [rows, setRows] = useState<ParsedStudentImportRow[]>([]);
  const [fileName, setFileName] = useState<string>("");
  const [parseError, setParseError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{
    importedCount: number;
    rowErrors: { rowIndex: number; nis: string; reason: string }[];
  } | null>(null);

  function downloadTemplateCsv() {
    const header = [
      "nis",
      "full_name",
      "class_name",
      "guru_wali_email",
      "parent_name",
      "parent_email",
    ];
    const sample = [
      "2026001",
      "Ahmad Pratama",
      "X-RPL-1",
      "guruwali@sekolah.sch.id",
      "Budi Pratama",
      "ortu.ahmad@gmail.com",
    ];
    const csv =
      "\uFEFF" +
      header.map(sanitizeCsvCell).join(",") +
      "\r\n" +
      sample.map(sanitizeCsvCell).join(",");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "template-import-siswa-sipks.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setParseError(null);
    setResult(null);
    setFileName(file.name);

    try {
      let matrix: string[][];
      if (file.name.toLowerCase().endsWith(".xlsx")) {
        const { readSheet } = await import("read-excel-file/browser");
        const raw = await readSheet(file);
        matrix = raw.map((r) =>
          r.map((cell) => (cell === null || cell === undefined ? "" : String(cell).trim()))
        );
      } else {
        const text = await file.text();
        matrix = parseCsvRows(text);
      }

      if (matrix.length < 2) {
        setParseError("File harus berisi baris header dan minimal 1 baris data.");
        setRows([]);
        return;
      }

      const headers = matrix[0].map((h) => h.toLowerCase().trim());
      const idxNis = headers.indexOf("nis");
      const idxName = headers.indexOf("full_name");
      const idxClass = headers.indexOf("class_name");

      if (idxNis === -1 || idxName === -1 || idxClass === -1) {
        setParseError(
          'Kolom wajib tidak lengkap. Pastikan header memiliki "nis", "full_name", dan "class_name".'
        );
        setRows([]);
        return;
      }

      const idxGw = headers.indexOf("guru_wali_email");
      const idxParentName = headers.indexOf("parent_name");
      const idxParentEmail = headers.indexOf("parent_email");

      const parsedRows: ParsedStudentImportRow[] = matrix
        .slice(1, 501)
        .filter((r) => r.some((cell) => cell.length > 0))
        .map((r) => ({
          nis: r[idxNis] ?? "",
          full_name: r[idxName] ?? "",
          class_name: r[idxClass] ?? "",
          guru_wali_email: idxGw >= 0 ? r[idxGw] ?? "" : "",
          parent_name: idxParentName >= 0 ? r[idxParentName] ?? "" : "",
          parent_email: idxParentEmail >= 0 ? r[idxParentEmail] ?? "" : "",
        }));

      setRows(parsedRows);
    } catch {
      setParseError("Gagal membaca file. Gunakan format .csv atau .xlsx yang valid.");
      setRows([]);
    }
  }

  async function handleImport() {
    if (rows.length === 0 || submitting) return;
    setSubmitting(true);
    setParseError(null);
    try {
      const res = await fetch("/api/students/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rows }),
      });
      const json = await res.json();
      if (!res.ok) {
        setParseError(json.error ?? "Import gagal");
        if (json.rowErrors) {
          setResult({ importedCount: 0, rowErrors: json.rowErrors });
        }
        return;
      }
      setResult(json);
      if (json.importedCount > 0) {
        onImported();
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Import Massal Data Siswa (CSV / XLSX)
            </h3>
            <p className="text-xs text-slate-500">
              Maksimal 500 baris per batch. Data dengan NIS sama akan diperbarui
              otomatis.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700">
            <Upload className="h-4 w-4" />
            Pilih File .CSV / .XLSX
            <input
              type="file"
              accept=".csv,.xlsx"
              onChange={handleFileChange}
              className="hidden"
            />
          </label>
          <span className="text-xs text-slate-600">
            {fileName || "Belum ada file dipilih"}
          </span>
          <button
            type="button"
            onClick={downloadTemplateCsv}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700 hover:underline"
          >
            <Download className="h-3.5 w-3.5" />
            Unduh Template CSV
          </button>
        </div>

        {parseError && (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{parseError}</span>
          </div>
        )}

        {result && (
          <div className="mt-4 space-y-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
            <p className="flex items-center gap-1.5 font-semibold">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              Berhasil mengimpor {result.importedCount} siswa.
            </p>
            {result.rowErrors.length > 0 && (
              <ul className="list-disc pl-5 text-rose-700">
                {result.rowErrors.slice(0, 10).map((e) => (
                  <li key={`${e.rowIndex}-${e.nis}`}>
                    Baris {e.rowIndex} (NIS {e.nis}): {e.reason}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {rows.length > 0 && (
          <div className="mt-4 space-y-3">
            <p className="text-xs font-semibold text-slate-700">
              Preview ({rows.length} baris siap diproses)
            </p>
            <div className="max-h-56 overflow-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[11px] text-slate-600">
                  <tr>
                    <th className="px-3 py-2">NIS</th>
                    <th className="px-3 py-2">Nama</th>
                    <th className="px-3 py-2">Kelas</th>
                    <th className="px-3 py-2">Guru Wali</th>
                    <th className="px-3 py-2">Email Ortu</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.slice(0, 20).map((r, i) => (
                    <tr key={`${r.nis}-${i}`}>
                      <td className="px-3 py-1.5 font-mono">{r.nis}</td>
                      <td className="px-3 py-1.5 font-medium">{r.full_name}</td>
                      <td className="px-3 py-1.5">{r.class_name}</td>
                      <td className="px-3 py-1.5 text-slate-500">
                        {r.guru_wali_email || "-"}
                      </td>
                      <td className="px-3 py-1.5 text-slate-500">
                        {r.parent_email || "-"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Tutup
          </button>
          <button
            type="button"
            disabled={rows.length === 0 || submitting}
            onClick={handleImport}
            className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            {submitting ? "Memproses..." : `Proses Import (${rows.length})`}
          </button>
        </div>
      </div>
    </div>
  );
}
