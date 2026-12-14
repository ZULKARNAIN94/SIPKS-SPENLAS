import { ShieldCheck, AlertTriangle } from "lucide-react";
import { getPublicSupabaseEnv } from "@/lib/env";
import { LoginForm } from "./login-form";

export const dynamic = "force-dynamic";

function sanitizeNextPath(raw?: string): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) {
    return "/dashboard";
  }
  return raw;
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const params = await searchParams;
  const nextPath = sanitizeNextPath(params.next);
  const envConfigured = Boolean(getPublicSupabaseEnv());

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-600 text-white">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">Masuk SIPKS</h1>
            <p className="text-xs text-slate-500">
              Sistem Informasi Poin Kedisiplinan Siswa
            </p>
          </div>
        </div>

        {!envConfigured && (
          <div className="mb-5 flex gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div>
              <p className="font-semibold">Konfigurasi Supabase belum diisi</p>
              <p className="mt-0.5 text-amber-800">
                Salin <code>.env.example</code> menjadi <code>.env.local</code>{" "}
                dan isi <code>NEXT_PUBLIC_SUPABASE_URL</code> serta{" "}
                <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code>.
              </p>
            </div>
          </div>
        )}

        {params.error && (
          <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
            Autentikasi gagal atau tautan kedaluwarsa. Silakan coba masuk lagi.
          </div>
        )}

        <LoginForm nextPath={nextPath} disabled={!envConfigured} />
      </div>
    </main>
  );
}
