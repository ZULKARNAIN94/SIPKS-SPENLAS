import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SIPKS — Sistem Informasi Poin Kedisiplinan Siswa",
  description:
    "Aplikasi pencatatan poin kedisiplinan siswa, pemantauan SP1–SP3, dan pembinaan BK terintegrasi.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body className="min-h-screen bg-slate-50 font-sans text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}
