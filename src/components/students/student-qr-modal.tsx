"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { X, Printer } from "lucide-react";
import type { StudentRow } from "@/types/database";

export function StudentQrModal({
  student,
  onClose,
}: {
  student: StudentRow;
  onClose: () => void;
}) {
  const [qrDataUrl, setQrDataUrl] = useState<string>("");

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(student.qr_token, {
      width: 220,
      margin: 2,
      color: { dark: "#0f172a", light: "#ffffff" },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [student.qr_token]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between print:hidden">
          <h3 className="text-sm font-bold text-slate-900">
            Kartu QR Pelajar
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-col items-center rounded-xl border border-slate-200 bg-slate-50 p-5 text-center">
          <p className="text-xs font-semibold uppercase tracking-wide text-indigo-700">
            SIPKS — Kartu Kedisiplinan
          </p>
          <p className="mt-1 text-base font-bold text-slate-900">
            {student.full_name}
          </p>
          <p className="text-xs text-slate-600">
            NIS: {student.nis} • {student.classes?.name ?? "-"}
          </p>

          <div className="my-4 rounded-xl bg-white p-3 shadow-xs">
            {qrDataUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={qrDataUrl}
                alt={`QR ${student.full_name}`}
                width={220}
                height={220}
              />
            ) : (
              <div className="h-[220px] w-[220px] animate-pulse rounded bg-slate-100" />
            )}
          </div>

          <p className="font-mono text-[10px] text-slate-400">
            TOKEN: {student.qr_token.slice(0, 12)}...
          </p>
        </div>

        <div className="mt-4 flex gap-2 print:hidden">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            <Printer className="h-4 w-4" />
            Cetak Kartu
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
