"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { BarChart3, Download, Printer } from "lucide-react";
import { sanitizeCsvCell } from "@/lib/utils/csv";
import type {
  AcademicPeriod,
  ClassRoom,
  SpRule,
  ViolationCategory,
} from "@/types/database";

export interface AnalyticsRecord {
  id: string;
  student_id: string;
  academic_period_id: string;
  points_snapshot: number;
  occurred_at: string;
  student_nis: string;
  student_name: string;
  class_id: string;
  class_name: string;
  category_id: string;
  category_name: string;
}

export function AnalyticsClient({
  periods,
  classes,
  categories,
  spRules,
  records,
}: {
  periods: AcademicPeriod[];
  classes: ClassRoom[];
  categories: ViolationCategory[];
  spRules: SpRule[];
  records: AnalyticsRecord[];
}) {
  const defaultPeriod =
    periods.find((p) => p.is_active)?.id ?? periods[0]?.id ?? "all";
  const [periodId, setPeriodId] = useState<string>(defaultPeriod);
  const [classId, setClassId] = useState<string>("all");
  const [categoryId, setCategoryId] = useState<string>("all");

  const sp1Threshold = spRules[0]?.min_points ?? 25;

  const filtered = useMemo(() => {
    return records.filter((r) => {
      if (periodId !== "all" && r.academic_period_id !== periodId) return false;
      if (classId !== "all" && r.class_id !== classId) return false;
      if (categoryId !== "all" && r.category_id !== categoryId) return false;
      return true;
    });
  }, [records, periodId, classId, categoryId]);

  const stats = useMemo(() => {
    const byCategory = new Map<string, { name: string; count: number; points: number }>();
    const byClass = new Map<string, { name: string; count: number; points: number }>();
    const byMonth = new Map<string, { label: string; count: number; points: number }>();
    const byStudent = new Map<
      string,
      { id: string; nis: string; name: string; className: string; count: number; points: number }
    >();

    let totalPoints = 0;

    for (const r of filtered) {
      totalPoints += r.points_snapshot;

      const cat = byCategory.get(r.category_name) ?? {
        name: r.category_name,
        count: 0,
        points: 0,
      };
      cat.count += 1;
      cat.points += r.points_snapshot;
      byCategory.set(r.category_name, cat);

      const cls = byClass.get(r.class_name) ?? {
        name: r.class_name,
        count: 0,
        points: 0,
      };
      cls.count += 1;
      cls.points += r.points_snapshot;
      byClass.set(r.class_name, cls);

      const d = new Date(r.occurred_at);
      const monthKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      const monthLabel = d.toLocaleDateString("id-ID", {
        month: "short",
        year: "2-digit",
      });
      const m = byMonth.get(monthKey) ?? { label: monthLabel, count: 0, points: 0 };
      m.count += 1;
      m.points += r.points_snapshot;
      byMonth.set(monthKey, m);

      const st = byStudent.get(r.student_id) ?? {
        id: r.student_id,
        nis: r.student_nis,
        name: r.student_name,
        className: r.class_name,
        count: 0,
        points: 0,
      };
      st.count += 1;
      st.points += r.points_snapshot;
      byStudent.set(r.student_id, st);
    }

    const categoryRows = Array.from(byCategory.values()).sort(
      (a, b) => b.count - a.count
    );
    const classRows = Array.from(byClass.values()).sort(
      (a, b) => b.points - a.points
    );
    const monthRows = Array.from(byMonth.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-6)
      .map(([, val]) => val);
    const topStudents = Array.from(byStudent.values())
      .sort((a, b) => b.points - a.points)
      .slice(0, 15);
    const spAlertStudents = Array.from(byStudent.values()).filter(
      (s) => s.points >= sp1Threshold
    ).length;

    return {
      totalEvents: filtered.length,
      totalPoints,
      affectedStudents: byStudent.size,
      spAlertStudents,
      categoryRows,
      classRows,
      monthRows,
      topStudents,
    };
  }, [filtered, sp1Threshold]);

  function exportRecapCsv() {
    const header = [
      "NIS",
      "Nama Siswa",
      "Kelas",
      "Jumlah Pelanggaran",
      "Total Poin",
    ];
    const rows = stats.topStudents.map((s) => [
      s.nis,
      s.name,
      s.className,
      s.count,
      s.points,
    ]);
    const csv =
      "\uFEFF" +
      [header, ...rows]
        .map((r) => r.map(sanitizeCsvCell).join(","))
        .join("\r\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "rekap-analitik-sipks.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  const maxCatCount = Math.max(1, ...stats.categoryRows.map((c) => c.count));
  const maxMonthCount = Math.max(1, ...stats.monthRows.map((m) => m.count));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold text-slate-900">
            <BarChart3 className="h-5 w-5 text-indigo-600" />
            Analitik Kedisiplinan Siswa
          </h1>
          <p className="text-xs text-slate-600">
            Analisis tren pelanggaran per semester, kelas, dan kategori sesuai
            hak akses peran Anda.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={exportRecapCsv}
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
            Cetak PDF
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <section className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:grid-cols-3 print:hidden">
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-slate-600">
            Periode Semester
          </label>
          <select
            value={periodId}
            onChange={(e) => setPeriodId(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
          >
            <option value="all">Semua Periode</option>
            {periods.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
                {p.is_active ? " (Aktif)" : ""}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-slate-600">
            Kelas
          </label>
          <select
            value={classId}
            onChange={(e) => setClassId(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
          >
            <option value="all">Semua Kelas</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-slate-600">
            Kategori Pelanggaran
          </label>
          <select
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
          >
            <option value="all">Semua Kategori</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* KPI Summary */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs text-slate-500">Total Kejadian</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">
            {stats.totalEvents}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs text-slate-500">Akumulasi Poin</p>
          <p className="mt-1 text-2xl font-bold text-rose-700">
            {stats.totalPoints}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs text-slate-500">Siswa Tercatat</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">
            {stats.affectedStudents}
          </p>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 shadow-xs">
          <p className="text-xs text-amber-800">
            Mencapai Ambang SP1 ({sp1Threshold}+ poin)
          </p>
          <p className="mt-1 text-2xl font-bold text-amber-900">
            {stats.spAlertStudents}
          </p>
        </div>
      </section>

      {/* Grafik Kategori & Tren Bulanan */}
      <section className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="text-sm font-bold text-slate-900">
            Distribusi per Kategori Pelanggaran
          </h2>
          <div className="mt-4 space-y-3">
            {stats.categoryRows.length === 0 ? (
              <p className="text-xs text-slate-500">Belum ada data pada filter ini.</p>
            ) : (
              stats.categoryRows.map((cat) => {
                const pct = Math.round((cat.count / maxCatCount) * 100);
                return (
                  <div key={cat.name} className="space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span className="font-medium text-slate-800">
                        {cat.name}
                      </span>
                      <span className="text-slate-500">
                        {cat.count} kasus ({cat.points} poin)
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-indigo-600"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="text-sm font-bold text-slate-900">
            Tren Kejadian (6 Bulan Terakhir)
          </h2>
          {stats.monthRows.length === 0 ? (
            <p className="mt-4 text-xs text-slate-500">
              Belum ada data pada filter ini.
            </p>
          ) : (
            <div className="mt-6 flex h-44 items-end gap-3 border-b border-slate-200 pb-2">
              {stats.monthRows.map((m) => {
                const heightPct = Math.max(8, Math.round((m.count / maxMonthCount) * 100));
                return (
                  <div
                    key={m.label}
                    className="flex flex-1 flex-col items-center gap-1.5"
                  >
                    <span className="text-[11px] font-bold text-slate-700">
                      {m.count}
                    </span>
                    <div
                      className="w-full max-w-12 rounded-t-lg bg-indigo-500 transition-all"
                      style={{ height: `${heightPct}%` }}
                      title={`${m.label}: ${m.count} kasus (${m.points} poin)`}
                    />
                    <span className="text-[10px] text-slate-500">{m.label}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Top Kelas & Siswa Prioritas Pembinaan */}
      <section className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-4">
          <h2 className="text-sm font-bold text-slate-900">
            Poin per Kelas
          </h2>
          <div className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200">
            {stats.classRows.length === 0 ? (
              <p className="p-4 text-xs text-slate-500">Belum ada data.</p>
            ) : (
              stats.classRows.slice(0, 10).map((c) => (
                <div
                  key={c.name}
                  className="flex items-center justify-between px-3.5 py-2.5 text-xs"
                >
                  <span className="font-semibold text-slate-800">{c.name}</span>
                  <span className="text-slate-600">
                    {c.count} kasus • <strong>{c.points} poin</strong>
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-8">
          <h2 className="text-sm font-bold text-slate-900">
            Siswa Prioritas Pembinaan (Top 15 Poin Tertinggi)
          </h2>
          <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] text-slate-600">
                <tr>
                  <th className="px-3.5 py-2">NIS</th>
                  <th className="px-3.5 py-2">Nama Siswa</th>
                  <th className="px-3.5 py-2">Kelas</th>
                  <th className="px-3.5 py-2">Kasus</th>
                  <th className="px-3.5 py-2 text-right">Total Poin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {stats.topStudents.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-4 py-6 text-center text-slate-500"
                    >
                      Belum ada data pelanggaran.
                    </td>
                  </tr>
                ) : (
                  stats.topStudents.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50/70">
                      <td className="px-3.5 py-2 font-mono text-slate-600">
                        {s.nis}
                      </td>
                      <td className="px-3.5 py-2 font-semibold text-slate-900">
                        <Link
                          href={`/students/${s.id}`}
                          className="hover:text-indigo-600 hover:underline"
                        >
                          {s.name}
                        </Link>
                      </td>
                      <td className="px-3.5 py-2">{s.className}</td>
                      <td className="px-3.5 py-2">{s.count}</td>
                      <td className="px-3.5 py-2 text-right font-bold text-rose-700">
                        {s.points} poin
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}
