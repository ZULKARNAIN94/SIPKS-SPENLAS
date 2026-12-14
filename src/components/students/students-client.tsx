"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, QrCode, Search, Upload } from "lucide-react";
import type { ClassRoom, Profile, StudentRow } from "@/types/database";

const StudentQrModal = dynamic(
  () => import("./student-qr-modal").then((m) => m.StudentQrModal),
  { ssr: false }
);

const StudentImportModal = dynamic(
  () => import("./student-import-modal").then((m) => m.StudentImportModal),
  { ssr: false }
);

export function StudentsClient({
  isAdmin,
  initialStudents,
  classes,
  profiles,
}: {
  isAdmin: boolean;
  initialStudents: StudentRow[];
  classes: ClassRoom[];
  profiles: Profile[];
}) {
  const router = useRouter();
  const [students, setStudents] = useState(initialStudents);
  const [search, setSearch] = useState("");
  const [classFilter, setClassFilter] = useState("");
  const [qrStudent, setQrStudent] = useState<StudentRow | null>(null);
  const [showImport, setShowImport] = useState(false);

  // Form tambah siswa (Admin)
  const [nis, setNis] = useState("");
  const [fullName, setFullName] = useState("");
  const [classId, setClassId] = useState(classes[0]?.id ?? "");
  const [guruWaliId, setGuruWaliId] = useState("");
  const [parentName, setParentName] = useState("");
  const [parentEmail, setParentEmail] = useState("");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  const guruWaliList = useMemo(
    () => profiles.filter((p) => p.role === "guru_wali" || p.role === "admin"),
    [profiles]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      if (classFilter && s.class_id !== classFilter) return false;
      if (!q) return true;
      return (
        s.full_name.toLowerCase().includes(q) || s.nis.toLowerCase().includes(q)
      );
    });
  }, [students, search, classFilter]);

  async function handleAddStudent(e: React.FormEvent) {
    e.preventDefault();
    if (saving || !classId) return;
    setSaving(true);
    setMsg(null);
    try {
      const res = await fetch("/api/students", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nis: nis.trim(),
          full_name: fullName.trim(),
          class_id: classId,
          guru_wali_id: guruWaliId || null,
          parent_name: parentName.trim() || null,
          parent_email: parentEmail.trim() || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setMsg({ type: "err", text: json.error ?? "Gagal menambah siswa" });
        return;
      }
      setStudents((prev) => [json.data, ...prev]);
      setNis("");
      setFullName("");
      setParentName("");
      setParentEmail("");
      setMsg({ type: "ok", text: `Siswa "${json.data.full_name}" ditambahkan.` });
    } finally {
      setSaving(false);
    }
  }

  async function updateGuruWali(studentId: string, nextGuruWaliId: string) {
    const res = await fetch("/api/students", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: studentId,
        guru_wali_id: nextGuruWaliId || null,
      }),
    });
    const json = await res.json();
    if (res.ok) {
      setStudents((prev) =>
        prev.map((s) => (s.id === studentId ? json.data : s))
      );
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Data Siswa & Kartu QR
          </h1>
          <p className="text-xs text-slate-600">
            Menampilkan siswa sesuai cakupan peran Anda (termasuk penugasan Guru
            Wali lintas kelas).
          </p>
        </div>

        {isAdmin && (
          <button
            type="button"
            onClick={() => setShowImport(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <Upload className="h-4 w-4" />
            Import CSV / XLSX
          </button>
        )}
      </div>

      {msg && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs font-medium ${
            msg.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          {msg.text}
        </div>
      )}

      {isAdmin && (
        <form
          onSubmit={handleAddStudent}
          className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:grid-cols-6"
        >
          <p className="text-xs font-bold text-slate-900 sm:col-span-6">
            Tambah Siswa Tunggal
          </p>
          <input
            type="text"
            required
            value={nis}
            onChange={(e) => setNis(e.target.value)}
            placeholder="NIS"
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
          />
          <input
            type="text"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Nama lengkap siswa"
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs sm:col-span-2"
          />
          <select
            required
            value={classId}
            onChange={(e) => setClassId(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
          >
            <option value="">-- Pilih Kelas --</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            value={guruWaliId}
            onChange={(e) => setGuruWaliId(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
          >
            <option value="">-- Guru Wali (opsional) --</option>
            {guruWaliList.map((g) => (
              <option key={g.id} value={g.id}>
                {g.full_name}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={saving || classes.length === 0}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            <Plus className="h-3.5 w-3.5" />
            {saving ? "Menyimpan..." : "Tambah"}
          </button>
          <input
            type="text"
            value={parentName}
            onChange={(e) => setParentName(e.target.value)}
            placeholder="Nama Orang Tua/Wali (opsional)"
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs sm:col-span-3"
          />
          <input
            type="email"
            value={parentEmail}
            onChange={(e) => setParentEmail(e.target.value)}
            placeholder="Email Orang Tua untuk notifikasi SP (opsional)"
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs sm:col-span-3"
          />
        </form>
      )}

      {/* Filter & Tabel */}
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-60 flex-1">
            <Search className="absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama atau NIS siswa..."
              className="w-full rounded-xl border border-slate-300 py-2 pr-3 pl-9 text-xs focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
          >
            <option value="">Semua Kelas</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] text-slate-600">
              <tr>
                <th className="px-4 py-2.5">NIS</th>
                <th className="px-4 py-2.5">Nama Siswa</th>
                <th className="px-4 py-2.5">Kelas</th>
                <th className="px-4 py-2.5">Guru Wali</th>
                <th className="px-4 py-2.5">Email Orang Tua</th>
                <th className="px-4 py-2.5 text-right">Kartu QR</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-6 text-center text-slate-500"
                  >
                    Tidak ada data siswa yang cocok.
                  </td>
                </tr>
              ) : (
                filtered.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2.5 font-mono text-slate-700">
                      {s.nis}
                    </td>
                    <td className="px-4 py-2.5 font-semibold text-slate-900">
                      <Link
                        href={`/students/${s.id}`}
                        className="hover:text-indigo-600 hover:underline"
                      >
                        {s.full_name}
                      </Link>
                    </td>
                    <td className="px-4 py-2.5">{s.classes?.name ?? "-"}</td>
                    <td className="px-4 py-2.5">
                      {isAdmin ? (
                        <select
                          value={s.guru_wali_id ?? ""}
                          onChange={(e) => updateGuruWali(s.id, e.target.value)}
                          className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs"
                        >
                          <option value="">-- Belum ada --</option>
                          {guruWaliList.map((g) => (
                            <option key={g.id} value={g.id}>
                              {g.full_name}
                            </option>
                          ))}
                        </select>
                      ) : (
                        s.guru_wali?.full_name ?? "-"
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-slate-500">
                      {s.parent_email ?? "-"}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => setQrStudent(s)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        <QrCode className="h-3.5 w-3.5" />
                        QR
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {qrStudent && (
        <StudentQrModal
          student={qrStudent}
          onClose={() => setQrStudent(null)}
        />
      )}

      {showImport && (
        <StudentImportModal
          onClose={() => setShowImport(false)}
          onImported={() => {
            router.refresh();
          }}
        />
      )}
    </div>
  );
}
