import Link from "next/link";
import { redirect } from "next/navigation";
import { ShieldCheck, Zap, Users, FileCheck2, ArrowRight } from "lucide-react";
import { getAuthenticatedContext } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const ctx = await getAuthenticatedContext();
  if (ctx) {
    redirect("/dashboard");
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col justify-between px-6 py-12">
      <header className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <p className="text-base font-bold tracking-tight text-slate-900">
              SIPKS
            </p>
            <p className="text-xs text-slate-500">
              Sistem Informasi Poin Kedisiplinan Siswa
            </p>
          </div>
        </div>
        <Link
          href="/login"
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700"
        >
          Masuk Portal
          <ArrowRight className="h-4 w-4" />
        </Link>
      </header>

      <section className="my-12 grid gap-10 lg:grid-cols-2 lg:items-center">
        <div className="space-y-5">
          <span className="inline-flex items-center rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700 ring-1 ring-indigo-200">
            Portal Kedisiplinan Sekolah Terpadu
          </span>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            Pencatatan Poin Cepat, Transparan, dan Terkendali.
          </h1>
          <p className="text-base leading-relaxed text-slate-600">
            Hubungkan Admin Kesiswaan, Guru BK, Wali Kelas, Guru Wali lintas
            kelas, Guru Mapel, serta Orang Tua/Siswa dalam satu alur
            kedisiplinan yang terukur menuju pembinaan tepat waktu.
          </p>
          <div className="flex flex-wrap gap-3 pt-1">
            <Link
              href="/login"
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700"
            >
              Mulai Masuk
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <Zap className="mb-3 h-5 w-5 text-indigo-600" />
            <h2 className="text-sm font-semibold text-slate-900">
              Pencatatan Instan
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Cari NIS/nama atau scan QR kartu pelajar beserta unggah foto bukti
              terkompresi otomatis.
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <Users className="mb-3 h-5 w-5 text-emerald-600" />
            <h2 className="text-sm font-semibold text-slate-900">
              Akses 6 Peran Terisolasi
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Row Level Security memastikan Wali Kelas, Guru Wali, Guru Mapel,
              dan Orang Tua hanya melihat data haknya.
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <FileCheck2 className="mb-3 h-5 w-5 text-amber-600" />
            <h2 className="text-sm font-semibold text-slate-900">
              Otomatisasi SP1–SP3
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Ambang batas poin terdeteksi otomatis, terhubung dengan pembinaan
              BK & penerbitan PDF resmi.
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <ShieldCheck className="mb-3 h-5 w-5 text-sky-600" />
            <h2 className="text-sm font-semibold text-slate-900">
              Keamanan Berlapis
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Autentikasi PKCE, CSP ketat, bucket bukti privat, dan BFF proxy
              bertanda tangan HMAC.
            </p>
          </div>
        </div>
      </section>

      <footer className="border-t border-slate-200 pt-6 text-xs text-slate-500">
        SIPKS — Single-School Deployment • Next.js + Vercel + Supabase + Scoped
        GAS Bridge
      </footer>
    </main>
  );
}
