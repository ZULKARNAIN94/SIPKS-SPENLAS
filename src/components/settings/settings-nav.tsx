"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Layers, ShieldAlert, UsersRound } from "lucide-react";

const TABS = [
  { href: "/settings", label: "Kategori & Jenis Pelanggaran", icon: Layers },
  { href: "/settings/rules", label: "Ambang SP & Periode", icon: ShieldAlert },
  { href: "/settings/users", label: "Kelas & Akun Pengguna", icon: UsersRound },
];

export function SettingsNav() {
  const pathname = usePathname();

  return (
    <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-4">
      {TABS.map((tab) => {
        const active = pathname === tab.href;
        const Icon = tab.icon;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
              active
                ? "bg-indigo-600 text-white shadow-xs"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            <Icon className="h-4 w-4" />
            {tab.label}
          </Link>
        );
      })}
    </div>
  );
}
