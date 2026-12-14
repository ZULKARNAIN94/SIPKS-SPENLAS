import type { AppRole } from "@/types/database";

export interface RoleMeta {
  role: AppRole;
  label: string;
  shortDesc: string;
  defaultPath: string;
  capabilities: string[];
}

export const ROLE_META: Record<AppRole, RoleMeta> = {
  admin: {
    role: "admin",
    label: "Admin / Waka Kesiswaan",
    shortDesc: "Pengaturan tata tertib, manajemen siswa/guru, & kontrol penuh sistem",
    defaultPath: "/dashboard",
    capabilities: [
      "Kelola kategori & jenis pelanggaran beserta bobot poin",
      "Atur ambang batas SP1, SP2, SP3 & periode semester",
      "Kelola kelas, Wali Kelas, Guru Wali lintas kelas & import siswa",
      "Akses penuh analitik, audit log & penerbitan SP",
    ],
  },
  guru_bk: {
    role: "guru_bk",
    label: "Guru BK",
    shortDesc: "Tindak lanjut kasus SP, konseling siswa & penerbitan surat peringatan",
    defaultPath: "/dashboard",
    capabilities: [
      "Review kasus pelanggaran yang mencapai ambang batas SP1/SP2/SP3",
      "Catat riwayat pembinaan & catatan privat BK",
      "Terbitkan PDF Surat Peringatan & kirim notifikasi email resmi",
      "Akses analitik kedisiplinan seluruh siswa",
    ],
  },
  wali_kelas: {
    role: "wali_kelas",
    label: "Wali Kelas",
    shortDesc: "Pemantauan poin & tindak lanjut siswa pada satu kelas binaan",
    defaultPath: "/dashboard",
    capabilities: [
      "Pantau akumulasi poin & status SP siswa di kelas binaan",
      "Catat pelanggaran cepat + unggah foto bukti",
      "Terima notifikasi eskalasi SP siswa di kelasnya",
    ],
  },
  guru_wali: {
    role: "guru_wali",
    label: "Guru Wali",
    shortDesc: "Pendampingan akademik & kedisiplinan siswa asuhan lintas kelas",
    defaultPath: "/dashboard",
    capabilities: [
      "Pantau poin & perkembangan pembinaan siswa asuhan lintas kelas",
      "Catat pelanggaran cepat + unggah foto bukti",
      "Terima notifikasi eskalasi SP siswa asuhannya",
    ],
  },
  guru_mapel: {
    role: "guru_mapel",
    label: "Guru Mapel / Piket",
    shortDesc: "Pencatatan pelanggaran cepat di kelas maupun lingkungan sekolah",
    defaultPath: "/dashboard",
    capabilities: [
      "Cari siswa instan atau scan QR kartu pelajar",
      "Catat pelanggaran & unggah foto bukti",
      "Lihat daftar riwayat pencatatan yang dibuat sendiri",
    ],
  },
  siswa_ortu: {
    role: "siswa_ortu",
    label: "Portal Siswa / Orang Tua",
    shortDesc: "Pemantauan transparan poin, riwayat pelanggaran & dokumen SP",
    defaultPath: "/dashboard",
    capabilities: [
      "Lihat akumulasi poin pelanggaran semester aktif",
      "Lihat rincian pelanggaran & jadwal/ringkasan pembinaan",
      "Unduh PDF Surat Peringatan (SP) resmi jika diterbitkan",
    ],
  },
};

export function isAppRole(value: unknown): value is AppRole {
  return typeof value === "string" && value in ROLE_META;
}
