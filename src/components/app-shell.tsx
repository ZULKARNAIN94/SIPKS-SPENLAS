"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ShieldCheck,
  LayoutDashboard,
  ClipboardPlus,
  Users,
  Settings,
  FileWarning,
  BarChart3,
} from "lucide-react";
import { ROLE_META } from "@/lib/auth/roles";
import { SignOutButton } from "@/app/dashboard/sign-out-button";
import type { Profile } from "@/types/database";

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: Profile["role"][];
}

const NAV_ITEMS: NavItem[] = [
  {
    href: "/dashboard",
    label: "Ringkasan",
    icon: LayoutDashboard,
    roles: ["admin", "guru_bk", "wali_kelas", "guru_wali", "guru_mapel", "siswa_ortu"],
  },
  {
    href: "/record",
    label: "Catat Pelanggaran",
    icon: ClipboardPlus,
    roles: ["admin", "guru_bk", "wali_kelas", "guru_wali", "guru_mapel"],
  },
  {
    href: "/cases",
    label: "Kasus SP & BK",
    icon: FileWarning,
    roles: ["admin", "guru_bk", "wali_kelas", "guru_wali", "siswa_ortu"],
  },
  {
    href: "/students",
    label: "Data Siswa",
    icon: Users,
    roles: ["admin", "guru_bk", "wali_kelas", "guru_wali"],
  },
  {
    href: "/analytics",
    label: "Analitik",
    icon: BarChart3,
    roles: ["admin", "guru_bk", "wali_kelas", "guru_wali"],
  },
  {
    href: "/settings",
    label: "Pengaturan",
    icon: Settings,
    roles: ["admin"],
  },
];

export function AppShell({
  profile,
  children,
}: {
  profile: Profile;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const meta = ROLE_META[profile.role];
  const visibleItems = NAV_ITEMS.filter((item) =>
    item.roles.includes(profile.role)
  );

  return (
    <div className="min-h-screen bg-slate-50 print:bg-white">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur print:hidden">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Link href="/dashboard" className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-xs">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-bold leading-tight text-slate-900">
                  SIPKS
                </p>
                <p className="text-[11px] text-slate-500">{meta.label}</p>
              </div>
            </Link>

            <nav className="ml-4 hidden items-center gap-1 lg:flex">
              {visibleItems.map((item) => {
                const active =
                  pathname === item.href ||
                  (item.href !== "/dashboard" && pathname.startsWith(item.href));
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      active
                        ? "bg-indigo-50 text-indigo-700"
                        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-xs font-semibold text-slate-800">
                {profile.full_name}
              </p>
              <p className="text-[11px] text-slate-500">{profile.email}</p>
            </div>
            <SignOutButton />
          </div>
        </div>

        {/* Mobile & Tablet Nav */}
        <nav className="flex gap-1 overflow-x-auto border-t border-slate-100 px-4 py-2 lg:hidden">
          {visibleItems.map((item) => {
            const active =
              pathname === item.href ||
              (item.href !== "/dashboard" && pathname.startsWith(item.href));
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? "bg-indigo-50 text-indigo-700"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 print:max-w-none print:p-0">
        {children}
      </main>
    </div>
  );
}
