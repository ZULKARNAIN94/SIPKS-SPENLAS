"use client";

import { useState } from "react";
import { Plus, Power, UserPlus } from "lucide-react";
import { ROLE_META } from "@/lib/auth/roles";
import type {
  AcademicPeriod,
  AppRole,
  ClassRoom,
  Profile,
} from "@/types/database";

const ROLES: AppRole[] = [
  "admin",
  "guru_bk",
  "wali_kelas",
  "guru_wali",
  "guru_mapel",
  "siswa_ortu",
];

export function UsersClassesClient({
  initialProfiles,
  initialClasses,
  activePeriod,
}: {
  initialProfiles: Profile[];
  initialClasses: ClassRoom[];
  activePeriod: AcademicPeriod | null;
}) {
  const [profiles, setProfiles] = useState(initialProfiles);
  const [classes, setClasses] = useState(initialClasses);

  // Form Akun Baru
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<AppRole>("guru_mapel");
  const [creatingUser, setCreatingUser] = useState(false);

  // Form Kelas Baru
  const [className, setClassName] = useState("");
  const [gradeLevel, setGradeLevel] = useState("10");
  const [waliKelasId, setWaliKelasId] = useState("");
  const [creatingClass, setCreatingClass] = useState(false);

  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  const waliCandidates = profiles.filter(
    (p) => p.is_active && (p.role === "wali_kelas" || p.role === "admin")
  );

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    if (creatingUser) return;
    setCreatingUser(true);
    setMsg(null);
    try {
      const res = await fetch("/api/settings/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: fullName.trim(),
          email: email.trim(),
          password,
          role,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setMsg({ type: "err", text: json.error ?? "Gagal membuat akun" });
        return;
      }
      setProfiles((prev) => [...prev, json.data]);
      setFullName("");
      setEmail("");
      setPassword("");
      setMsg({
        type: "ok",
        text: `Akun "${json.data.full_name}" (${ROLE_META[json.data.role as AppRole].label}) siap digunakan.`,
      });
    } finally {
      setCreatingUser(false);
    }
  }

  async function toggleUserActive(user: Profile) {
    const res = await fetch("/api/settings/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: user.id, is_active: !user.is_active }),
    });
    const json = await res.json();
    if (!res.ok) {
      setMsg({ type: "err", text: json.error ?? "Gagal memperbarui status" });
      return;
    }
    setProfiles((prev) => prev.map((p) => (p.id === user.id ? json.data : p)));
  }

  async function handleCreateClass(e: React.FormEvent) {
    e.preventDefault();
    if (creatingClass) return;
    setCreatingClass(true);
    setMsg(null);
    try {
      const res = await fetch("/api/settings/classes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: className.trim(),
          grade_level: Number(gradeLevel),
          wali_kelas_id: waliKelasId || null,
          academic_period_id: activePeriod?.id ?? null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setMsg({ type: "err", text: json.error ?? "Gagal menambah kelas" });
        return;
      }
      const wali = profiles.find((p) => p.id === waliKelasId) ?? null;
      setClasses((prev) => [
        ...prev,
        {
          ...json.data,
          wali_kelas: wali
            ? { id: wali.id, full_name: wali.full_name, email: wali.email }
            : null,
        },
      ]);
      setClassName("");
      setWaliKelasId("");
      setMsg({ type: "ok", text: `Kelas "${json.data.name}" ditambahkan.` });
    } finally {
      setCreatingClass(false);
    }
  }

  async function updateClassWali(classId: string, nextWaliId: string) {
    const res = await fetch("/api/settings/classes", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: classId,
        wali_kelas_id: nextWaliId || null,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setMsg({ type: "err", text: json.error ?? "Gagal mengubah wali kelas" });
      return;
    }
    const wali = profiles.find((p) => p.id === nextWaliId) ?? null;
    setClasses((prev) =>
      prev.map((c) =>
        c.id === classId
          ? {
              ...c,
              wali_kelas_id: json.data.wali_kelas_id,
              wali_kelas: wali
                ? { id: wali.id, full_name: wali.full_name, email: wali.email }
                : null,
            }
          : c
      )
    );
    setMsg({ type: "ok", text: "Penugasan Wali Kelas diperbarui." });
  }

  return (
    <div className="space-y-6">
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

      {/* Bagian Kelas & Wali Kelas */}
      <section className="grid gap-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-7">
          <h2 className="text-sm font-bold text-slate-900">
            Daftar Kelas & Penugasan Wali Kelas
          </h2>
          <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
            {classes.length === 0 ? (
              <p className="p-4 text-xs text-slate-500">
                Belum ada kelas terdaftar. Tambahkan kelas di formulir samping.
              </p>
            ) : (
              classes.map((cls) => (
                <div
                  key={cls.id}
                  className="flex flex-wrap items-center justify-between gap-3 p-3"
                >
                  <div>
                    <p className="text-xs font-bold text-slate-900">
                      {cls.name}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Tingkat {cls.grade_level}
                    </p>
                  </div>
                  <select
                    value={cls.wali_kelas_id ?? ""}
                    onChange={(e) => updateClassWali(cls.id, e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  >
                    <option value="">-- Belum ada Wali Kelas --</option>
                    {waliCandidates.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.full_name}
                      </option>
                    ))}
                  </select>
                </div>
              ))
            )}
          </div>
        </div>

        <form
          onSubmit={handleCreateClass}
          className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 lg:col-span-5"
        >
          <h3 className="text-xs font-bold text-slate-900">Tambah Kelas Baru</h3>
          <input
            type="text"
            required
            value={className}
            onChange={(e) => setClassName(e.target.value)}
            placeholder="Nama kelas (misal: X-RPL-1)"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
          />
          <input
            type="number"
            required
            min={1}
            max={12}
            value={gradeLevel}
            onChange={(e) => setGradeLevel(e.target.value)}
            placeholder="Tingkat (7-12)"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
          />
          <select
            value={waliKelasId}
            onChange={(e) => setWaliKelasId(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
          >
            <option value="">-- Pilih Wali Kelas (opsional) --</option>
            {waliCandidates.map((w) => (
              <option key={w.id} value={w.id}>
                {w.full_name}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={creatingClass}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
          >
            <Plus className="h-3.5 w-3.5" />
            {creatingClass ? "Menyimpan..." : "Tambah Kelas"}
          </button>
        </form>
      </section>

      {/* Bagian Akun Pengguna */}
      <section className="grid gap-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-7">
          <h2 className="text-sm font-bold text-slate-900">
            Akun Pengguna ({profiles.length})
          </h2>
          <div className="max-h-96 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200">
            {profiles.map((user) => (
              <div
                key={user.id}
                className="flex items-center justify-between gap-3 p-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-slate-900">
                    {user.full_name}
                    {!user.is_active && (
                      <span className="ml-1.5 rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                        Nonaktif
                      </span>
                    )}
                  </p>
                  <p className="truncate text-[11px] text-slate-500">
                    {user.email} •{" "}
                    <span className="font-semibold text-indigo-700">
                      {ROLE_META[user.role].label}
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => toggleUserActive(user)}
                  title={user.is_active ? "Nonaktifkan akun" : "Aktifkan akun"}
                  className={`rounded-lg p-1.5 ${
                    user.is_active
                      ? "text-emerald-600 hover:bg-emerald-50"
                      : "text-slate-400 hover:bg-slate-100"
                  }`}
                >
                  <Power className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </div>

        <form
          onSubmit={handleCreateUser}
          className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 lg:col-span-5"
        >
          <h3 className="text-xs font-bold text-slate-900">
            Buat Akun Pengguna Baru
          </h3>
          <input
            type="text"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Nama lengkap"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
          />
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email akun"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
          />
          <input
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password awal (min 8 karakter)"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
          />
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as AppRole)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
          >
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {ROLE_META[r].label}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={creatingUser}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            <UserPlus className="h-3.5 w-3.5" />
            {creatingUser ? "Membuat..." : "Buat Akun"}
          </button>
        </form>
      </section>
    </div>
  );
}
