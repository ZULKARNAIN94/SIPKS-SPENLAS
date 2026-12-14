import Link from "next/link";
import {
  CheckCircle2,
  ClipboardPlus,
  Users,
  Settings,
  AlertTriangle,
  Calendar,
  ArrowRight,
  FileWarning,
  BarChart3,
  FileText,
} from "lucide-react";
import { requireAuthenticatedContext } from "@/lib/auth/session";
import { ROLE_META, isAppRole } from "@/lib/auth/roles";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/app-shell";
import { SignOutButton } from "./sign-out-button";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const ctx = await requireAuthenticatedContext();
  const profile = ctx.profile;

  if (!profile || !profile.is_active || !isAppRole(profile.role)) {
    return (
      <main className="mx-auto flex min-h-screen max-w-xl items-center justify-center px-6">
        <div className="w-full rounded-2xl border border-amber-200 bg-white p-8 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <h1 className="text-lg font-bold text-slate-900">
              Profil Peran Belum Aktif
            </h1>
            <SignOutButton />
          </div>
          <p className="text-sm leading-relaxed text-slate-600">
            Akun <strong>{ctx.email}</strong> telah terautentikasi, namun Admin
            Kesiswaan belum menugaskan peran aktif pada tabel{" "}
            <code>profiles</code>. Hubungi Admin SIPKS sekolah untuk aktivasi
            peran Anda.
          </p>
        </div>
      </main>
    );
  }

  const meta = ROLE_META[profile.role];
  const supabase = await createSupabaseServerClient();

  let activePeriodId: string | null = null;
  let activePeriodName = "Belum diatur";
  let studentCount = 0;
  let violationCount = 0;
  let pendingSpCount = 0;
  let pendingCasesPreview: {
    id: string;
    student_id: string;
    sp_level: number;
    total_points_at_trigger: number;
    student_name: string;
    class_name: string;
  }[] = [];

  let linkedChildren: {
    id: string;
    nis: string;
    full_name: string;
    class_name: string;
    active_points: number;
  }[] = [];

  if (supabase) {
    const { data: activePeriod } = await supabase
      .from("academic_periods")
      .select("id, name")
      .eq("is_active", true)
      .maybeSingle();

    if (activePeriod) {
      activePeriodId = activePeriod.id;
      activePeriodName = activePeriod.name;

      const [{ count: vCount }, { count: spCount }] = await Promise.all([
        supabase
          .from("violation_records")
          .select("id", { count: "exact", head: true })
          .eq("academic_period_id", activePeriod.id),
        profile.role !== "guru_mapel"
          ? supabase
              .from("sp_cases")
              .select("id", { count: "exact", head: true })
              .eq("academic_period_id", activePeriod.id)
              .eq("status", "pending_review")
          : Promise.resolve({ count: 0 }),
      ]);
      violationCount = vCount ?? 0;
      pendingSpCount = spCount ?? 0;

      if (profile.role !== "guru_mapel" && profile.role !== "siswa_ortu") {
        const { data: spPreview } = await supabase
          .from("sp_cases")
          .select(
            "id, student_id, sp_level, total_points_at_trigger, student:students(full_name, classes(name))"
          )
          .eq("academic_period_id", activePeriod.id)
          .eq("status", "pending_review")
          .order("created_at", { ascending: false })
          .limit(5);

        pendingCasesPreview = (spPreview ?? []).map((row) => {
          const st = row.student as unknown as {
            full_name: string;
            classes?: { name: string } | null;
          } | null;
          return {
            id: row.id,
            student_id: row.student_id,
            sp_level: row.sp_level,
            total_points_at_trigger: row.total_points_at_trigger,
            student_name: st?.full_name ?? "Siswa",
            class_name: st?.classes?.name ?? "-",
          };
        });
      }
    }

    const { count: sCount } = await supabase
      .from("students")
      .select("id", { count: "exact", head: true })
      .eq("is_active", true);
    studentCount = sCount ?? 0;

    if (profile.role === "siswa_ortu") {
      const { data: myStudents } = await supabase
        .from("students")
        .select("id, nis, full_name, classes(name)")
        .eq("is_active", true);

      if (myStudents && myStudents.length > 0) {
        const ids = myStudents.map((s) => s.id);
        const { data: vr } = activePeriodId
          ? await supabase
              .from("violation_records")
              .select("student_id, points_snapshot")
              .eq("academic_period_id", activePeriodId)
              .in("student_id", ids)
          : { data: [] };

        const ptsMap = new Map<string, number>();
        for (const r of vr ?? []) {
          ptsMap.set(
            r.student_id,
            (ptsMap.get(r.student_id) ?? 0) + r.points_snapshot
          );
        }

        linkedChildren = myStudents.map((s) => {
          const cls = s.classes as unknown as { name: string } | null;
          return {
            id: s.id,
            nis: s.nis,
            full_name: s.full_name,
            class_name: cls?.name ?? "-",
            active_points: ptsMap.get(s.id) ?? 0,
          };
        });
      }
    }
  }

  const canRecord = profile.role !== "siswa_ortu";
  const canViewStudents = [
    "admin",
    "guru_bk",
    "wali_kelas",
    "guru_wali",
  ].includes(profile.role);

  return (
    <AppShell profile={profile}>
      <div className="space-y-6">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
                <Calendar className="h-3.5 w-3.5" />
                Periode Aktif: {activePeriodName}
              </span>
              <h1 className="mt-2 text-2xl font-bold text-slate-900">
                Selamat datang, {profile.full_name}
              </h1>
              <p className="mt-1 text-sm text-slate-600">{meta.shortDesc}</p>
            </div>
            {canRecord && (
              <Link
                href="/record"
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700"
              >
                <ClipboardPlus className="h-4 w-4" />
                Catat Pelanggaran Cepat
              </Link>
            )}
          </div>

          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <p className="text-xs font-medium text-slate-500">
                {profile.role === "siswa_ortu"
                  ? "Siswa Terhubung"
                  : "Siswa Terjangkau Peran"}
              </p>
              <p className="mt-1 text-2xl font-bold text-slate-900">
                {studentCount}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <p className="text-xs font-medium text-slate-500">
                {profile.role === "guru_mapel"
                  ? "Catatan Saya (Periode Aktif)"
                  : "Pelanggaran Periode Aktif"}
              </p>
              <p className="mt-1 text-2xl font-bold text-slate-900">
                {violationCount}
              </p>
            </div>
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4">
              <p className="flex items-center gap-1.5 text-xs font-medium text-amber-800">
                <AlertTriangle className="h-3.5 w-3.5" />
                Kasus SP Menunggu Review
              </p>
              <p className="mt-1 text-2xl font-bold text-amber-900">
                {pendingSpCount}
              </p>
            </div>
          </div>
        </section>

        {/* Portal Khusus Siswa / Orang Tua */}
        {profile.role === "siswa_ortu" && (
          <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="text-sm font-bold text-slate-900">
              Ringkasan Kedisiplinan Siswa
            </h2>
            {linkedChildren.length === 0 ? (
              <p className="text-xs text-slate-500">
                Belum ada data siswa yang ditautkan ke akun Anda. Hubungi Admin
                Kesiswaan untuk penautan akun orang tua/siswa.
              </p>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                {linkedChildren.map((child) => (
                  <div
                    key={child.id}
                    className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4"
                  >
                    <div>
                      <p className="text-base font-bold text-slate-900">
                        {child.full_name}
                      </p>
                      <p className="text-xs text-slate-600">
                        NIS {child.nis} • Kelas {child.class_name}
                      </p>
                      <p className="mt-2 inline-flex rounded-full bg-rose-50 px-3 py-1 text-xs font-bold text-rose-700">
                        Akumulasi Poin: {child.active_points} poin
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Link
                        href={`/students/${child.id}`}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        Lihat Riwayat & Cetak PDF
                      </Link>
                      <Link
                        href="/cases"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        Status SP & Pembinaan
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Antrean SP Menunggu Review untuk Admin / BK / Wali Kelas / Guru Wali */}
        {pendingCasesPreview.length > 0 && (
          <section className="rounded-2xl border border-amber-200 bg-white p-6 shadow-xs">
            <div className="flex items-center justify-between gap-3">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <FileWarning className="h-4 w-4 text-amber-600" />
                Antrean SP Menunggu Review BK
              </h2>
              <Link
                href="/cases"
                className="text-xs font-semibold text-indigo-700 hover:underline"
              >
                Kelola Semua Kasus →
              </Link>
            </div>
            <div className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200">
              {pendingCasesPreview.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 p-3 text-xs"
                >
                  <div>
                    <Link
                      href={`/students/${item.student_id}`}
                      className="font-bold text-slate-900 hover:text-indigo-600 hover:underline"
                    >
                      {item.student_name}
                    </Link>
                    <span className="ml-2 text-slate-500">
                      ({item.class_name})
                    </span>
                  </div>
                  <span className="rounded-full bg-amber-50 px-2.5 py-0.5 font-bold text-amber-800">
                    SP {item.sp_level} • {item.total_points_at_trigger} poin
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Menu Cepat */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {canRecord && (
            <Link
              href="/record"
              className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-indigo-300"
            >
              <ClipboardPlus className="h-5 w-5 text-indigo-600" />
              <h2 className="mt-3 flex items-center justify-between text-sm font-bold text-slate-900">
                Pencatatan & Scan QR
                <ArrowRight className="h-4 w-4 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-indigo-600" />
              </h2>
              <p className="mt-1 text-xs text-slate-600">
                Input pelanggaran instan lewat pencarian nama/NIS atau QR kartu
                pelajar plus upload bukti terkompresi.
              </p>
            </Link>
          )}

          {profile.role !== "guru_mapel" && (
            <Link
              href="/cases"
              className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-indigo-300"
            >
              <FileWarning className="h-5 w-5 text-rose-600" />
              <h2 className="mt-3 flex items-center justify-between text-sm font-bold text-slate-900">
                Kasus SP & Konseling BK
                <ArrowRight className="h-4 w-4 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-rose-600" />
              </h2>
              <p className="mt-1 text-xs text-slate-600">
                Pantau eskalasi SP1–SP3 dan catat/lihat riwayat pembinaan BK
                sesuai cakupan hak akses peran.
              </p>
            </Link>
          )}

          {canViewStudents && (
            <Link
              href="/students"
              className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-indigo-300"
            >
              <Users className="h-5 w-5 text-emerald-600" />
              <h2 className="mt-3 flex items-center justify-between text-sm font-bold text-slate-900">
                Data Siswa & Rekap PDF
                <ArrowRight className="h-4 w-4 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-emerald-600" />
              </h2>
              <p className="mt-1 text-xs text-slate-600">
                Buka detail riwayat poin per siswa, cetak rekap PDF, kartu QR,
                dan import massal CSV/XLSX.
              </p>
            </Link>
          )}

          {canViewStudents && (
            <Link
              href="/analytics"
              className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-indigo-300"
            >
              <BarChart3 className="h-5 w-5 text-sky-600" />
              <h2 className="mt-3 flex items-center justify-between text-sm font-bold text-slate-900">
                Analitik & Filter Semester
                <ArrowRight className="h-4 w-4 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-sky-600" />
              </h2>
              <p className="mt-1 text-xs text-slate-600">
                Tren bulanan, kategori pelanggaran terbanyak, peringkat kelas,
                dan daftar siswa prioritas pembinaan.
              </p>
            </Link>
          )}

          {profile.role === "admin" && (
            <Link
              href="/settings"
              className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-indigo-300"
            >
              <Settings className="h-5 w-5 text-amber-600" />
              <h2 className="mt-3 flex items-center justify-between text-sm font-bold text-slate-900">
                Pengaturan Tata Tertib
                <ArrowRight className="h-4 w-4 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-amber-600" />
              </h2>
              <p className="mt-1 text-xs text-slate-600">
                Atur kategori & jenis pelanggaran beserta poin, ambang SP1–SP3,
                periode semester, kelas, dan akun pengguna.
              </p>
            </Link>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <h2 className="text-sm font-bold text-slate-900">
            Hak Akses Peran: {meta.label}
          </h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {meta.capabilities.map((cap) => (
              <div
                key={cap}
                className="flex items-start gap-2.5 rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs text-slate-700"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <span>{cap}</span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
