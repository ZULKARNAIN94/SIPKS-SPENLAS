# Product Requirements Document (PRD): Sistem Informasi Poin Kedisiplinan Siswa (SIPKS)

---

## Metadata

| Field | Value |
| :--- | :--- |
| **Nama Produk** | Sistem Informasi Poin Kedisiplinan Siswa (`SIPKS`) |
| **Versi** | `v1.0` |
| **Status** | `Ready for Implementation` |
| **Cakupan Deployment** | `Single-School` (Satu Sekolah) |
| **Target Stack** | `GitHub + Vercel (Next.js App Router + TypeScript + Tailwind CSS) + Supabase` |
| **Google Apps Script (GAS)** | `Enabled — Terbatas Khusus Generate Surat Peringatan (Docs/Drive PDF) & Notifikasi Email (Gmail Workspace)` |
| **Tanggal Pembaruan** | `2026-12-14` |

---

## 1. Ringkasan Eksekutif & Visi Produk

### 1.1 Latar Belakang Masalah
Pencatatan pelanggaran kedisiplinan siswa secara manual (buku tata tertib atau spreadsheet terpisah) menyebabkan keterlambatan rekap poin, ketidaksinkronan informasi antara Guru Mapel, Wali Kelas, Guru Wali (pendamping akademik lintas kelas), dan Guru BK, serta keterlambatan penerbitan Surat Peringatan (SP) kepada orang tua/wali.

### 1.2 Solusi
**SIPKS** adalah aplikasi web terpusat berbasis **Next.js (App Router) + Supabase** yang dirancang untuk **pencatatan pelanggaran cepat** (pencarian instan atau scan QR kartu pelajar), **perhitungan poin pelanggaran otomatis** menuju ambang batas **SP1 / SP2 / SP3**, **riwayat pembinaan BK**, **dashboard analitik per kelas/kategori/semester**, serta **portal transparan untuk siswa dan orang tua**. Untuk kebutuhan administrasi resmi sekolah berbasis Google Workspace, SIPKS mengintegrasikan **Google Apps Script (GAS)** secara terisolasi melalui server proxy aman guna membuat PDF Surat Peringatan dari template Google Docs/Drive dan mengirim notifikasi email via Gmail Workspace tanpa memperlambat antarmuka web.

### 1.3 Indikator Keberhasilan (KPIs)
- **KPI Produk & Operasional**:
  - Waktu pencatatan 1 kejadian pelanggaran (cari siswa/scan QR → pilih jenis pelanggaran → simpan) `<= 15 detik`.
  - `100%` kasus yang melewati ambang batas poin SP otomatis memicu status eskalasi SP dan antrean notifikasi/dokumen.
  - Zero duplikasi pencatatan akibat klik ganda atau koneksi tidak stabil (*idempotent submission*).
- **KPI Engineering (Performa & Keamanan)**:
  - Core Web Vitals (mobile 4G preset): `LCP <= 2.5s` (target `<= 1.8s`), `INP <= 200ms` (target `<= 100ms`), `CLS <= 0.1` (`0.00–0.05`).
  - `100%` tabel publik PostgreSQL dilindungi **Row Level Security (RLS)** dengan pengujian lintas-peran negatif (*zero cross-tenant/cross-student data leak*).
  - Zero secret server (`SUPABASE_SERVICE_ROLE_KEY`, `GAS_WEBAPP_URL`, `GAS_HMAC_SECRET`) di client bundle.

---

## 2. Pengguna, Peran (RBAC) & Alur Kritis

### 2.1 Persona & Matriks Peran (RBAC)

| Role (`app_role`) | Deskripsi | Wajib Login? | Hak Akses & Kapabilitas Utama |
| :--- | :--- | :--- | :--- |
| `anon` | Pengunjung tidak terautentikasi | Tidak | Hanya halaman login `/login` dan halaman info/error publik. **Tidak boleh** mengakses data siswa atau pelanggaran apa pun. |
| `admin` | Admin / Wakil Kepala Sekolah Bidang Kesiswaan | Ya | Akses penuh: kelola tahun ajaran/semester, kategori & jenis pelanggaran beserta poin, ambang batas SP, import data siswa massal, kelola akun guru/wali/siswa, lihat audit log & semua analitik. |
| `guru_bk` | Guru Bimbingan Konseling (BK) | Ya | Lihat seluruh data pelanggaran & siswa, validasi/verifikasi kasus SP1/SP2/SP3, catat riwayat pembinaan/konseling BK, picu penerbitan PDF SP & notifikasi email, akses analitik penuh. |
| `wali_kelas` | Wali Kelas (1 kelas spesifik) | Ya | Lihat ringkasan poin, riwayat pelanggaran, status SP, dan pembinaan BK **khusus siswa di kelas binaannya**; input pelanggaran cepat; terima notifikasi eskalasi siswa kelasnya. |
| `guru_wali` | Guru Wali (pendamping akademik lintas kelas) | Ya | Lihat ringkasan poin, riwayat pelanggaran, status SP, dan pembinaan BK **khusus siswa asuhan (*mentee*) lintas kelas yang ditugaskan kepadanya**; input pelanggaran cepat; terima notifikasi eskalasi siswa asuhannya. |
| `guru_mapel` | Guru Mata Pelajaran / Guru Piket | Ya | Pencatatan pelanggaran cepat (cari NIS/nama/scan QR + upload foto bukti) dan melihat daftar pelanggaran yang **ia catat sendiri** (tanpa akses analitik global atau riwayat konseling privat BK). |
| `siswa_ortu` | Portal Siswa / Orang Tua | Ya | Akses *read-only* **khusus data milik siswa terkait**: total poin akumulasi per semester aktif, rincian riwayat pelanggaran, status SP1/SP2/SP3, jadwal/ringkasan pembinaan, serta unduh file PDF SP yang telah diterbitkan. Catatan internal privat BK tidak ditampilkan. |

### 2.2 Alur Pengguna Kritis (*Critical User Journeys*)
1. **Autentikasi & Sesi Aman**:
   - Pengguna login melalui Supabase Auth (**PKCE flow**) via Email/Password atau Magic Link → Next.js Server/Middleware memvalidasi sesi dengan `supabase.auth.getUser()` → membaca profil & role dari tabel `profiles` → redirect ke dashboard sesuai peran.
2. **Pencatatan Pelanggaran Cepat + Foto Bukti**:
   - Guru (`admin`/`guru_bk`/`wali_kelas`/`guru_wali`/`guru_mapel`) membuka menu **Catat Pelanggaran** → scan QR kartu pelajar (kamera browser lokal) atau ketik nama/NIS (debounced search `250ms`) → pilih kategori & jenis pelanggaran (poin terisi otomatis) → opsional unggah foto bukti (otomatis dikompresi di browser menjadi WebP/JPEG `<= 1 MB` sebelum upload ke bucket privat Supabase) → klik Simpan → UI tampilkan *optimistic feedback* instan.
3. **Otomatisasi Ambang Batas SP & Tindak Lanjut BK**:
   - Setiap penambahan pelanggaran memicu **PostgreSQL Trigger / RPC atomik** yang menghitung ulang total poin siswa pada periode semester aktif.
   - Jika total poin melewati ambang batas (`SP1`, `SP2`, atau `SP3`) yang belum pernah diterbitkan pada semester tersebut, sistem otomatis membuat record `sp_cases` (`status: 'pending_review'`), mengirim notifikasi internal ke `guru_bk`, `wali_kelas`, dan `guru_wali`, serta menyediakan tombol **"Terbitkan SP & Kirim Notifikasi"** bagi `guru_bk`/`admin`.
4. **Penerbitan PDF Surat Peringatan & Email via GAS (Non-Blocking)**:
   - `guru_bk` atau `admin` menyetujui penerbitan SP → Next.js Route Handler mencatat antrean di `sync_jobs` (`status: 'pending'`) dan langsung mengembalikan respons `202 Accepted` ke UI → server proxy menandatangani JSON envelope (**HMAC-SHA256**) ke GAS → GAS membuat dokumen Google Docs dari template resmi, mengekspornya ke PDF di Google Drive, mengirim email ke orang tua/wali & guru terkait melalui Gmail Workspace, lalu memperbarui status `sync_jobs` dan tautan dokumen di Supabase.
5. **Pengaturan Kategori & Jenis Pelanggaran (`admin`)**:
   - Admin membuka `/settings/violations` → membuat/mengedit **Kategori Pelanggaran** (misal: *Kedisiplinan*, *Kerapian*, *Kehadiran*, *Pelanggaran Berat*) → menambah/mengedit **Jenis Pelanggaran** di dalam kategori tersebut beserta bobot poin, deskripsi, dan status aktif/nonaktif (perubahan bobot poin berlaku untuk pencatatan baru agar histori poin lama tidak berubah secara retroaktif).

---

## 3. Batasan Ruang Lingkup (*Scope Boundaries*)

### 3.1 Dalam Ruang Lingkup (MVP / Phase 1)
- Sistem RBAC 6 peran (`admin`, `guru_bk`, `wali_kelas`, `guru_wali`, `guru_mapel`, `siswa_ortu`).
- Model akumulasi **poin pelanggaran saja** per periode semester/tahun ajaran dengan histori permanen lintas semester.
- Pencatatan pelanggaran cepat (pencarian NIS/nama + scanner QR kartu pelajar berbasis kamera) dan upload foto bukti terproteksi.
- Modul **Pengaturan**: Kategori Pelanggaran, Jenis Pelanggaran & Poin, Ambang Batas SP1/SP2/SP3, Periode Akademik, serta manajemen penugasan Wali Kelas & Guru Wali.
- Otomatisasi eskalasi status SP1/SP2/SP3 dan pencatatan riwayat konseling/pembinaan Guru BK.
- Dashboard analitik interaktif (filter periode semester, per kelas, per kategori, tren bulanan, daftar siswa prioritas pembinaan).
- Import data siswa massal (CSV/XLSX) dengan validasi baris & preview error, serta cetak/unduh rekap laporan PDF per siswa/kelas/semester.
- Integrasi Google Apps Script terbatas untuk **generate Surat Peringatan (Google Docs → PDF Drive)** dan **kirim notifikasi email (Gmail Workspace)**.

### 3.2 Di Luar Ruang Lingkup (Phase Selanjutnya / Explicitly Excluded)
- Multi-tenancy lintas sekolah (aplikasi dikhususkan untuk satu sekolah).
- Sistem poin prestasi / pengurangan poin pelanggaran (sesuai aturan sekolah: hanya akumulasi pelanggaran).
- Integrasi WhatsApp Gateway berbayar pihak ketiga, presensi biometrik/RFID gerbang, atau sinkronisasi otomatis Dapodik.
- Penggunaan Google Sheets / Google Apps Script sebagai database utama aplikasi atau sistem login pengguna.

---

## 4. Arsitektur Sistem & Tech Stack

### 4.1 Tanggung Jawab Komponen
- **GitHub**: Repository utama, proteksi branch `main`, wajib PR review & CI gates (`tsc --noEmit`, ESLint, unit/integration tests, `npm audit`, GitHub Secret Scanning & Push Protection).
- **Vercel (Frontend & BFF Server Layer)**:
  - **Framework**: **Next.js (App Router) + TypeScript + Tailwind CSS** (dipilih karena membutuhkan kombinasi SSR cookie auth yang aman, Server Components untuk rendering awal cepat tanpa membocorkan query logika, serta Route Handlers `/api/*` sebagai BFF Proxy ke GAS dan handler import massal).
  - **Edge & Caching**: Asset statis dan halaman shell disajikan melalui Vercel Edge Network dengan HTTP Security Headers ketat.
- **Supabase (Primary Backend & Data Layer)**:
  - **Auth**: PKCE flow, session cookie dikelola via `@supabase/ssr`.
  - **PostgreSQL**: Penyimpanan utama seluruh data master, transaksi pelanggaran, kasus SP, konseling BK, `sync_jobs`, dan `audit_logs` dengan **RLS wajib** di seluruh tabel.
  - **Storage**: Bucket privat `violation-evidences` (foto bukti pelanggaran) dan `sp-documents` (opsional salinan/cache PDF SP), diakses hanya melalui **Signed URL** berdurasi singkat (misal 5 menit).
  - **Database Functions / Triggers (RPC)**: Kalkulasi ulang akumulasi poin & deteksi ambang batas SP secara atomik dalam transaksi database.
- **Google Apps Script (Conditional Layer — Enabled & Scoped)**:
  - *Hasil Decision Gate*: **Diaktifkan secara terbatas** hanya untuk 2 kapabilitas Google Workspace: (1) merender template Google Docs SP menjadi PDF di Google Drive, dan (2) mengirim email notifikasi melalui Gmail Workspace.
  - Seluruh komunikasi ke GAS wajib melewati Next.js Route Handler BFF Proxy dengan **HMAC-SHA256 signed JSON envelope**.

### 4.2 Alur Data Tingkat Tinggi

```text
Browser (Next.js Client & RSC)
  ├── Static Assets & SSR Shell ──► Vercel Edge Network (CDN + CSP/Security Headers)
  ├── Auth & Data Terproteksi   ──► Supabase Postgres + Storage (JWT + RLS per Role)
  └── Import Massal / Trigger SP / Email
        │
        ▼
  Next.js Route Handler (/api/* BFF Proxy)
    ├── 1. Verifikasi sesi via supabase.auth.getUser() & cek role
    ├── 2. Validasi payload (Zod) & Rate Limiting (per IP + user_id)
    ├── 3. Simpan / Update status di Supabase (sync_jobs: 'pending')
    └── 4. [Khusus Generate SP / Email] Sign JSON Envelope (HMAC-SHA256)
             │
             ▼
       Google Apps Script Web App doPost(e)
         ├── Verifikasi timestamp (±60s) & signature HMAC
         ├── Cek idempotency cache (CacheService) + LockService
         ├── Generate PDF SP (Google Docs -> Drive PDF)
         └── Kirim email notifikasi (GmailApp)
```

---

## 5. Kebutuhan Fungsional (*Functional Requirements*)

| ID | Prioritas | Fitur / User Story | Kriteria Penerimaan (*Acceptance Criteria*) |
| :--- | :--- | :--- | :--- |
| `FR-01` | `P0` | **Manajemen Pengaturan Kategori, Jenis Pelanggaran & Poin** (`admin`) | - Admin dapat membuat, mengubah, dan menonaktifkan kategori pelanggaran.<br>- Di dalam kategori, Admin dapat menambah/mengubah jenis pelanggaran beserta bobot poin integer (`>= 1`).<br>- Mengubah bobot poin pada master jenis pelanggaran tidak mengubah poin transaksi pelanggaran yang sudah tercatat sebelumnya (`points_snapshot`). |
| `FR-02` | `P0` | **Manajemen Siswa, Kelas, Wali Kelas & Guru Wali** (`admin`) | - Admin dapat mengelola data kelas, menugaskan 1 `wali_kelas` per kelas, dan menugaskan `guru_wali` ke siswa lintas kelas.<br>- Setiap siswa memiliki NIS/NISN unik dan QR code identifier yang dapat dicetak/di-scan. |
| `FR-03` | `P0` | **Pencatatan Pelanggaran Cepat + Foto Bukti** (Seluruh Guru & Admin) | - Pencarian siswa (nama/NIS) merespons dalam `< 300ms` atau via scan QR kamera browser.<br>- Sistem otomatis mengisi bobot poin dari jenis pelanggaran terpilih (`read-only` bagi guru mapel).<br>- Foto bukti dikompresi di client (`<= 1 MB`, format JPG/PNG/WebP) dan diunggah ke Supabase Storage privat.<br>- Submit berulang dengan `client_request_id` sama tidak menghasilkan duplikasi record. |
| `FR-04` | `P0` | **Otomatisasi Akumulasi Poin & Ambang Batas SP1/SP2/SP3** | - Saat pelanggaran tersimpan, sistem otomatis menjumlahkan poin siswa pada `academic_period` aktif.<br>- Jika total poin `>= threshold` SP1/SP2/SP3 dan SP level tersebut belum terbit di periode aktif, record `sp_cases` berstatus `pending_review` otomatis dibuat. |
| `FR-05` | `P0` | **Pembinaan BK & Penerbitan SP PDF + Email (GAS)** (`guru_bk`, `admin`) | - Guru BK dapat mencatat log pembinaan/konseling (`counseling_logs`) dan menandai catatan sensitif sebagai `is_private_bk = true` (tidak terlihat oleh `siswa_ortu` & `guru_mapel`).<br>- Saat Guru BK/Admin klik **Terbitkan SP**, sistem membuat record `sync_jobs` dan langsung merespons UI tanpa freeze, sementara GAS men-generate PDF SP (Docs→Drive) dan mengirim email ke email orang tua & guru terkait. |
| `FR-06` | `P0` | **Portal Monitoring Khusus Peran (`wali_kelas`, `guru_wali`, `siswa_ortu`)** | - `wali_kelas` hanya melihat siswa di `class_id` binaannya.<br>- `guru_wali` hanya melihat siswa dengan `guru_wali_id = auth.uid()` lintas kelas.<br>- `siswa_ortu` hanya melihat poin, pelanggaran, status SP, dan PDF SP milik siswa terkait.<br>- Pengujian API langsung dengan token peran lain wajib mengembalikan `0` baris atau `403`. |
| `FR-07` | `P1` | **Dashboard Analitik & Filter Semester** | - Menampilkan total pelanggaran, tren mingguan/bulanan, top kategori pelanggaran, top kelas, dan daftar siswa mendekati/melewati ambang SP.<br>- Seluruh grafik dan tabel dapat difilter berdasarkan `academic_period_id` (semester/tahun ajaran), kelas, dan kategori. |
| `FR-08` | `P1` | **Import Massal Siswa (CSV/XLSX) & Export Rekap PDF** | - Admin dapat mengunggah CSV/XLSX berisi data siswa; sistem memvalidasi format NIS, kelas, email orang tua, dan menampilkan ringkasan baris valid vs error sebelum eksekusi batch upsert.<br>- Admin/Guru BK/Wali Kelas dapat mencetak/mengunduh rekap kedisiplinan PDF per siswa atau per kelas sesuai hak aksesnya. |

---

## 6. Model Data & Keamanan Supabase (RLS)

### 6.1 Tabel Database & Indeks Utama

> Semua kolom yang digunakan pada policy RLS, foreign key, dan sorting paginasi **wajib memiliki index**. Pada policy RLS, gunakan pola `(select auth.uid())` agar Postgres mengevaluasi fungsi sekali per statement (*initPlan*).

#### 1. `profiles`
| Kolom | Tipe | Constraint / Default | Index | Keterangan |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `uuid` | `PK, FK -> auth.users(id) ON DELETE CASCADE` | PK | ID user Supabase Auth |
| `full_name` | `text` | `NOT NULL` | — | Nama lengkap |
| `role` | `app_role` (enum) | `NOT NULL` | `B-tree` | `admin`, `guru_bk`, `wali_kelas`, `guru_wali`, `guru_mapel`, `siswa_ortu` |
| `email` | `text` | `NOT NULL, UNIQUE` | Unique | Email akun |
| `is_active` | `boolean` | `DEFAULT true, NOT NULL` | `B-tree` | Status aktif akun |
| `created_at` | `timestamptz` | `DEFAULT now(), NOT NULL` | — | Waktu pembuatan |

#### 2. `academic_periods`
| Kolom | Tipe | Constraint / Default | Index | Keterangan |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `uuid` | `PK, DEFAULT gen_random_uuid()` | PK | ID periode |
| `name` | `text` | `NOT NULL` | — | Misal: `2026/2027 - Ganjil` |
| `start_date` | `date` | `NOT NULL` | — | Tanggal mulai |
| `end_date` | `date` | `NOT NULL` | — | Tanggal selesai |
| `is_active` | `boolean` | `DEFAULT false, NOT NULL` | Partial Unique (`WHERE is_active`) | Hanya 1 periode aktif dalam satu waktu |

#### 3. `classes`
| Kolom | Tipe | Constraint / Default | Index | Keterangan |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `uuid` | `PK, DEFAULT gen_random_uuid()` | PK | ID kelas |
| `name` | `text` | `NOT NULL, UNIQUE` | Unique | Misal: `XI-IPA-2` |
| `grade_level` | `smallint` | `NOT NULL` | `B-tree` | Tingkat (`10`, `11`, `12` / `7`, `8`, `9`) |
| `wali_kelas_id` | `uuid` | `FK -> profiles(id) ON DELETE SET NULL` | `B-tree` | Wali kelas yang ditugaskan |
| `academic_period_id` | `uuid` | `FK -> academic_periods(id)` | `B-tree` | Periode kelas |

#### 4. `students`
| Kolom | Tipe | Constraint / Default | Index | Keterangan |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `uuid` | `PK, DEFAULT gen_random_uuid()` | PK | ID siswa |
| `nis` | `text` | `NOT NULL, UNIQUE` | Unique | Nomor Induk Siswa |
| `qr_token` | `text` | `NOT NULL, UNIQUE` | Unique | Token QR kartu pelajar (acak/non-prediktif) |
| `full_name` | `text` | `NOT NULL` | `GIN (pg_trgm)` | Pencarian cepat nama siswa |
| `class_id` | `uuid` | `FK -> classes(id) ON DELETE RESTRICT, NOT NULL` | `B-tree` | Kelas siswa (relasi ke `wali_kelas`) |
| `guru_wali_id` | `uuid` | `FK -> profiles(id) ON DELETE SET NULL` | `B-tree` | Pendamping akademik lintas kelas (`guru_wali`) |
| `parent_account_id` | `uuid` | `FK -> profiles(id) ON DELETE SET NULL` | `B-tree` | Akun login portal `siswa_ortu` |
| `parent_email` | `text` | `NULL` | — | Email tujuan notifikasi SP resmi |
| `parent_name` | `text` | `NULL` | — | Nama orang tua/wali untuk surat SP |
| `is_active` | `boolean` | `DEFAULT true, NOT NULL` | `B-tree` | Status aktif siswa |

#### 5. `violation_categories` & `violation_types` (Pengaturan Tata Tertib)
- `violation_categories`: `id (uuid PK)`, `name (text UNIQUE)`, `description (text)`, `sort_order (int)`, `is_active (boolean)`.
- `violation_types`: `id (uuid PK)`, `category_id (uuid FK -> violation_categories.id, indexed)`, `code (text UNIQUE)`, `name (text NOT NULL)`, `points (smallint CHECK (points > 0))`, `description (text)`, `is_active (boolean)`.

#### 6. `violation_records`
| Kolom | Tipe | Constraint / Default | Index | Keterangan |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `uuid` | `PK, DEFAULT gen_random_uuid()` | PK | ID transaksi pelanggaran |
| `client_request_id` | `uuid` | `NOT NULL, UNIQUE` | Unique | Idempotency key mencegah double-submit |
| `student_id` | `uuid` | `FK -> students(id) ON DELETE RESTRICT, NOT NULL` | `B-tree` | Siswa pelanggar |
| `academic_period_id` | `uuid` | `FK -> academic_periods(id) NOT NULL` | `B-tree` | Periode semester pencatatan |
| `violation_type_id` | `uuid` | `FK -> violation_types(id) NOT NULL` | `B-tree` | Jenis pelanggaran |
| `points_snapshot` | `smallint` | `NOT NULL, CHECK (points_snapshot > 0)` | — | Snapshot poin saat dicatat |
| `occurred_at` | `timestamptz` | `DEFAULT now(), NOT NULL` | `B-tree (DESC)` | Waktu kejadian & paginasi keyset |
| `notes` | `text` | `NULL` | — | Kronologi singkat |
| `evidence_path` | `text` | `NULL` | — | Path file di bucket privat Supabase |
| `recorded_by` | `uuid` | `FK -> profiles(id) NOT NULL, DEFAULT auth.uid()` | `B-tree` | Guru/admin pencatat |

#### 7. `sp_rules`, `sp_cases`, `counseling_logs`, `sync_jobs`, `audit_logs`
- `sp_rules`: `id (uuid PK)`, `level (smallint UNIQUE: 1/2/3)`, `title (text: SP1/SP2/SP3)`, `min_points (int CHECK (min_points > 0))`, `gdocs_template_id (text)`, `is_active (boolean)`.
- `sp_cases`: `id (uuid PK)`, `student_id (FK, indexed)`, `academic_period_id (FK, indexed)`, `sp_level (smallint)`, `total_points_at_trigger (int)`, `status (enum: pending_review, issued, resolved)`, `letter_number (text)`, `gdrive_file_id (text)`, `gdrive_pdf_url (text)`, `issued_by (FK -> profiles)`, `issued_at (timestamptz)`. Unique constraint: `(student_id, academic_period_id, sp_level)`.
- `counseling_logs`: `id (uuid PK)`, `student_id (FK, indexed)`, `sp_case_id (FK nullable)`, `counselor_id (FK -> profiles, indexed)`, `session_date (timestamptz)`, `summary (text)`, `follow_up_plan (text)`, `is_private_bk (boolean DEFAULT false)`.
- `sync_jobs`: `id (uuid PK)`, `idempotency_key (uuid UNIQUE)`, `job_type (enum: generate_sp_pdf, send_sp_email)`, `target_sp_case_id (FK -> sp_cases.id, indexed)`, `status (enum: pending, processing, completed, queued_retry, failed)`, `attempts (smallint DEFAULT 0)`, `last_error (text)`, `created_at (timestamptz)`, `updated_at (timestamptz)`.
- `audit_logs`: `id (uuid PK)`, `actor_id (FK -> profiles, indexed)`, `action (text)`, `entity_type (text)`, `entity_id (uuid)`, `metadata (jsonb)`, `created_at (timestamptz, indexed DESC)`.

### 6.2 Matriks Kebijakan Row Level Security (RLS)

> **Aturan Wajib**: `ALTER TABLE <nama_tabel> ENABLE ROW LEVEL SECURITY;` aktif pada **100% tabel** di schema `public`. Tanpa policy eksplisit = *default deny*.

| Tabel | `SELECT` | `INSERT` | `UPDATE` | `DELETE` |
| :--- | :--- | :--- | :--- | :--- |
| `profiles` | Diri sendiri (`id = (select auth.uid())`), atau `admin`/`guru_bk` | `admin` / server service role saat provisioning akun | Diri sendiri (kolom non-role) atau `admin` | `admin` saja (atau soft-disable `is_active`) |
| `academic_periods`, `violation_categories`, `violation_types`, `sp_rules` | Semua `authenticated` | `admin` saja | `admin` saja | Dilarang jika sudah direferensikan (`RESTRICT`); gunakan `is_active = false` |
| `classes` & `students` | `admin`, `guru_bk`, `guru_mapel` (kolom non-sensitif untuk lookup catat), `wali_kelas` (`classes.wali_kelas_id = uid`), `guru_wali` (`students.guru_wali_id = uid`), `siswa_ortu` (`students.parent_account_id = uid`) | `admin` saja | `admin` saja | `admin` (soft-disable `is_active = false`) |
| `violation_records` | `admin` & `guru_bk` (semua); `wali_kelas` (siswa di kelasnya); `guru_wali` (siswa asuhannya); `guru_mapel` (`recorded_by = uid`); `siswa_ortu` (`student.parent_account_id = uid`) | `admin`, `guru_bk`, `wali_kelas`, `guru_wali`, `guru_mapel` dengan `WITH CHECK (recorded_by = (select auth.uid()))` dan verifikasi server/trigger bahwa `points_snapshot` sesuai master | `admin` / `guru_bk` (dengan audit log), atau pencatat dalam batas waktu koreksi (misal 15 menit) | `admin` saja (soft-delete / void dengan audit log diutamakan) |
| `sp_cases` | Sama seperti `violation_records` (kecuali `guru_mapel` tidak melihat kasus SP siswa) | Dibuat oleh **DB Trigger / Server RPC** saja (`WITH CHECK (false)` dari client langsung) | `admin` & `guru_bk` | Dilarang (`false`) |
| `counseling_logs` | `admin` & `guru_bk` (semua); `wali_kelas` & `guru_wali` (siswa binaannya **dan** `is_private_bk = false`); `siswa_ortu` (siswa terkait **dan** `is_private_bk = false`) | `admin` & `guru_bk` (`counselor_id = (select auth.uid())`) | Pembuat (`counselor_id = uid`) atau `admin` | `admin` saja |
| `sync_jobs` & `audit_logs` | `admin` & `guru_bk` (read-only) | Server/BFF Proxy (`service_role`) atau DB trigger saja | Server/BFF Proxy (`service_role`) saja | Dilarang (`false`) |

### 6.3 Kebijakan Supabase Storage
- **Bucket `violation-evidences`**:
  - Visibilitas: **Private** (tidak pernah `public`).
  - Batasan: `file_size_limit = 2MB`, `allowed_mime_types = ['image/jpeg', 'image/png', 'image/webp']`.
  - Konvensi path: `{academic_period_id}/{student_id}/{uuid}.{ext}`.
  - Akses baca: Dihasilkan melalui **Signed URL berdurasi 300 detik** oleh Next.js Server/Route Handler setelah verifikasi otorisasi peran terhadap `violation_records`.

---

## 7. Integrasi Google Apps Script (GAS) — Terbatas & Terisolasi

> **Hasil Decision Gate**: **Enabled — Scoped Strictly to Google Workspace Features**. GAS digunakan **hanya** untuk menghasilkan PDF Surat Peringatan (Google Docs → Google Drive PDF) dan mengirim email notifikasi resmi sekolah (Gmail Workspace). GAS **tidak boleh** dipakai sebagai database, auth, atau dipanggil langsung dari browser.

### 7.1 Kasus Penggunaan Google Workspace yang Diizinkan
1. **Generate Surat Peringatan (SP1 / SP2 / SP3)**: Menyalin template Google Docs sekolah (`gdocs_template_id`), mengganti placeholder (`{{nama_siswa}}`, `{{nis}}`, `{{kelas}}`, `{{total_poin}}`, `{{daftar_pelanggaran}}`, `{{nomor_surat}}`, `{{tanggal}}`), mengekspor menjadi PDF ke folder Google Drive sekolah, dan mengembalikan `gdrive_file_id` + link akses PDF.
2. **Notifikasi Email Resmi Sekolah**: Mengirim email via `GmailApp` ke alamat `parent_email` (orang tua/wali) dengan CC opsional ke `wali_kelas`, `guru_wali`, dan `guru_bk` saat SP resmi diterbitkan.

### 7.2 Arsitektur Proxy Server-to-GAS & UX Non-Blocking ("Super Smooth")
- **Zero Direct Browser Calls**: Frontend hanya memanggil Next.js Route Handler `POST /api/integrations/google/issue-sp`. URL Web App GAS (`GAS_WEBAPP_URL`) dan secret tidak pernah dikirim ke client.
- **Non-Blocking Async Flow**:
  1. Guru BK klik *"Terbitkan SP & Kirim Notifikasi"* → API memvalidasi hak akses, membuat nomor surat, menyisipkan row `sync_jobs` (`status: 'pending'`), dan mengembalikan respons cepat (`202 Accepted`) sehingga UI langsung menampilkan badge *"Sedang memproses surat & email..."* tanpa membekukan layar selama *cold start* GAS (`1.5s–4s+`).
  2. Server BFF menjalankan pemanggilan GAS di background (`waitUntil` / async worker Vercel) atau retry otomatis jika terkena *rate limit* (`BUSY` / timeout).
  3. Setelah selesai, `sp_cases` diperbarui dengan `gdrive_file_id` & `status = 'issued'`, dan `sync_jobs` menjadi `completed`; UI melakukan polling ringan / Supabase Realtime subscription pada `sync_jobs` untuk menampilkan tombol **"Unduh PDF SP"** seketika.
- **Idempotency & Concurrency**:
  - Setiap permintaan menyertakan `idemKey` (`sync_jobs.idempotency_key`). GAS memeriksa `CacheService.getScriptCache()` dan mengunci eksekusi dengan `LockService.getScriptLock().tryLock(15000)` agar tidak pernah menerbitkan 2 surat PDF atau mengirim 2 email ganda untuk kasus SP yang sama.

### 7.3 Kontrol Keamanan Google Apps Script
- **Autentikasi Signed JSON Envelope**:
  - Karena `doPost(e)` di GAS **tidak dapat membaca custom HTTP headers**, Next.js BFF Proxy mengirim JSON envelope di body:
    `{ "ts": <unix_sec>, "idemKey": "<uuid>", "payloadStr": "<raw_json_string>", "sig": "<hex_hmac_sha256>" }`
  - Signature dihitung atas string kanonik `ts + "." + idemKey + "." + payloadStr` menggunakan `GAS_HMAC_SECRET` (minimal 32 byte acak) yang disimpan hanya di Vercel Encrypted Env Vars dan `PropertiesService.getScriptProperties()` di GAS.
  - `doPost(e)` wajib memverifikasi rentang waktu `ts` (`±60 detik`, anti-replay) dan perbandingan HMAC *constant-time* **sebelum** mem-parse `payloadStr` atau memanggil API Google apa pun.
- **Minimal OAuth Scopes (`appsscript.json`)**:
  - Hanya deklarasikan scope minimal yang benar-benar diperlukan:
    - `https://www.googleapis.com/auth/documents` (atau `drive.file` untuk salin & edit file yang dibuat aplikasi)
    - `https://www.googleapis.com/auth/drive.file`
    - `https://www.googleapis.com/auth/gmail.send`
  - **Dilarang** memakai scope luas seperti `https://www.googleapis.com/auth/drive` atau `https://mail.google.com/` (full inbox read/delete).
- **Sanitasi Injeksi Konten & Formula**:
  - Seluruh teks input pengguna (`notes`, `parent_name`, `full_name`) disanitasi sebelum disisipkan ke Google Docs / template HTML email (escape HTML tag) dan apabila suatu saat diekspor ke tabular/Sheets, karakter awal `=`, `+`, `-`, `@`, `\t`, `\r` wajib diawali tanda kutip `'`.
- **Mode Deployment**: `Execute as: Me` (akun layanan/tata usaha sekolah khusus) dan `Who has access: Anyone` yang diproteksi ketat oleh verifikasi HMAC pada baris pertama `doPost(e)` (karena server Vercel berada di luar domain Google Workspace).

---

## 8. Rekayasa Performa & UX "Super Lancar"

### 8.1 Budget Performa Terukur
- **LCP (Largest Contentful Paint)**: `<= 2.5s` (target `<= 1.8s` pada jaringan 4G seluler).
- **INP (Interaction to Next Paint)**: `<= 200ms` (target `<= 100ms` untuk pencarian siswa & pemilihan pelanggaran).
- **CLS (Cumulative Layout Shift)**: `<= 0.1` (target `0.00–0.05` dengan dimensi skeleton dan gambar tetap).
- **Initial JS Bundle**: `< 150 KB` gzipped untuk rute utama pencatatan & dashboard; komponen berat (library grafik analitik, QR camera scanner, XLSX parser import) wajib memakai `next/dynamic` (*lazy loaded*).
- **Latensi Query DB (P95)**: `< 150ms` untuk pencarian siswa dan daftar riwayat via indeks `pg_trgm` / `B-tree` dan **Supavisor Transaction Pooler** (port `6543`).

### 8.2 Taktik Kelancaran Frontend & Backend
- **Strategi Rendering Next.js**:
  - Shell navigasi dan halaman login di-render statis/SSR cepat dari Vercel Edge.
  - Halaman dashboard analitik dan tabel riwayat memanfaatkan **React `Suspense` streaming** + skeleton UI berdimensi presisi sehingga frame halaman langsung muncul seketika.
  - Data master (`violation_categories`, `violation_types`, `academic_periods`, `sp_rules`) di-cache dengan `TanStack Query` / Next.js revalidation (`staleTime: 5 menit`) + invalidasi terarah saat Admin mengubah Pengaturan.
- **Pencatatan Pelanggaran Tanpa Hambatan**:
  - Input pencarian siswa memakai debounce `250ms` + `AbortController` untuk membatalkan request usang.
  - Kompresi gambar bukti otomatis di browser (`canvas` resize max lebar `1280px` WebP/JPEG) sebelum upload agar di jaringan sekolah yang lambat tetap terasa instan.
  - **Optimistic UI**: Setelah klik Simpan, form langsung reset siap untuk input berikutnya sementara toast konfirmasi & sinkronisasi latar berjalan.
- **Efisiensi Query Supabase**:
  - Dilarang menggunakan `select('*')` di query produksi; pilih kolom spesifik yang dibutuhkan UI.
  - Gunakan **keyset/cursor pagination** berbasis `(occurred_at, id)` dengan batas maksimal `<= 50` baris per halaman.

---

## 9. Spesifikasi Keamanan & Hardening

### 9.1 Autentikasi, Sesi & Otorisasi Server
- Supabase Auth dengan **PKCE flow** dan cookie sesi `httpOnly`, `Secure`, `SameSite=Lax` melalui `@supabase/ssr`.
- Di Next.js Middleware, Server Components, dan seluruh Route Handlers, identitas pengguna wajib diverifikasi dengan `supabase.auth.getUser()` (bukan `getSession()` saja) agar JWT selalu tervalidasi ke server Auth.
- Tidak ada kepercayaan terhadap input client untuk `recorded_by`, `role`, `points_snapshot`, atau `student_id` yang di luar cakupan peran; validasi ulang di server + RLS + DB trigger.

### 9.2 HTTP Security Headers & CSP (Vercel / `next.config.ts`)
Wajib diterapkan pada seluruh route:
- `Content-Security-Policy`:
  - `default-src 'self'`
  - `script-src 'self'` (dengan nonce/strict-dynamic untuk Next.js SSR; tanpa `'unsafe-eval'` di produksi)
  - `style-src 'self' 'unsafe-inline'`
  - `img-src 'self' data: blob: https://<project-ref>.supabase.co`
  - `connect-src 'self' https://<project-ref>.supabase.co wss://<project-ref>.supabase.co` (**dilarang** mencantumkan `script.google.com` karena browser tidak boleh menghubungi GAS langsung)
  - `frame-ancestors 'none'`
  - `object-src 'none'`
  - `base-uri 'self'`
- `Strict-Transport-Security`: `max-age=63072000; includeSubDomains; preload`
- `X-Content-Type-Options`: `nosniff`
- `Referrer-Policy`: `strict-origin-when-cross-origin`
- `Permissions-Policy`: `camera=(self), microphone=(), geolocation=()` (*`camera=(self)` dibuka khusus origin sendiri untuk fitur scan QR kartu pelajar*).

### 9.3 Validasi Input, Rate Limiting & Manajemen Secret
- **Validasi Skema**: Validasi ketat menggunakan **Zod** pada seluruh form client dan API Route Handlers (`/api/*`), termasuk validasi file CSV/XLSX import massal (sanitasi formula injection saat export Excel/CSV rekap juga wajib diterapkan!).
- **Rate Limiting**: Pembatasan request per IP & per `user_id` pada endpoint login, pencatatan cepat, import massal, dan trigger `/api/integrations/google/issue-sp` (misal via Upstash Redis / Vercel WAF).
- **Kebersihan Secret**:
  - **Boleh di Client (`NEXT_PUBLIC_*`)**: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` saja.
  - **Wajib Server-Only (Vercel Encrypted Env Vars)**: `SUPABASE_SERVICE_ROLE_KEY`, `GAS_WEBAPP_URL`, `GAS_HMAC_SECRET`.

---

## 10. CI/CD, Environment & Operasional

- **Environment Pipeline**:
  1. `Local`: `.env.local` (gitignored) + Supabase CLI / project dev terpisah.
  2. `Preview`: Otomatis dibuat Vercel untuk setiap Pull Request GitHub, terhubung ke Supabase staging/branch.
  3. `Production`: Deploy otomatis dari branch `main` yang terproteksi.
- **GitHub PR Quality Gates**:
  - Wajib lolos `tsc --noEmit`, `eslint`, unit/integration tests (termasuk test validasi Zod & signing HMAC), serta `pnpm/npm audit`.
  - GitHub Secret Scanning & Dependabot aktif.
- **Operasional Supabase**:
  - Seluruh perubahan skema, fungsi trigger, dan kebijakan RLS wajib disimpan sebagai SQL migration terversi di `supabase/migrations/`.
  - Backup harian otomatis Supabase aktif untuk database produksi.

---

## 11. Mode Kegagalan (*Failure Modes*), Observabilitas & Fallback

| Skenario Kegagalan | Perilaku Sistem yang Diharapkan | Pengalaman Pengguna (UX) |
| :--- | :--- | :--- |
| **Koneksi lambat / klik ganda saat input pelanggaran** | `client_request_id` unik menolak duplikasi dengan idempotent return `200`. | Tombol masuk state *loading* seketika; tidak ada poin ganda tercatat. |
| **GAS quota habis / cold start timeout (`> 15s`) / error 5xx** | `sync_jobs` ditandai `queued_retry` dengan `attempts + 1` dan log error non-PII; dijadwalkan ulang. | Aplikasi web SIPKS tetap berjalan normal 100%; status SP menampilkan badge *"Menunggu sinkronisasi PDF/Email"* dengan tombol *"Coba Kirim Ulang"*. |
| **Gagal upload foto bukti ke Storage** | Transaksi tidak menggantung; error tertangkap sebelum `insert violation_records` (atau simpan tanpa foto dengan konfirmasi pengguna). | Pesan jelas dengan tombol *Retry Upload* tanpa menghapus isian form. |
| **Percobaan akses lintas peran (`wali_kelas` akses kelas lain / `siswa_ortu` akses siswa lain)** | Ditolak oleh Supabase RLS (`0` baris / `403`) dan dicatat jika mencurigakan. | Halaman menampilkan state *Tidak Memiliki Akses* yang aman tanpa membocorkan eksistensi ID siswa lain. |

---

## 12. Rencana Milestone & Checklist Verifikasi

### 12.1 Tahapan Implementasi
- **Milestone 1 — Fondasi, Auth & Skema Keamanan**: Setup repo GitHub + Next.js App Router + Tailwind + Vercel + Security Headers/CSP, migrasi penuh skema Supabase + Index + RLS seluruh 6 role, halaman login PKCE & manajemen user/role.
- **Milestone 2 — Pengaturan Tata Tertib & Pencatatan Pelanggaran Inti**: Modul Pengaturan (Kategori, Jenis Pelanggaran & Poin, Ambang Batas SP, Periode), Manajemen Siswa/Kelas/Wali Kelas/Guru Wali + Import Massal CSV/XLSX, Pencatatan Cepat (Cari/Scan QR + Kompresi & Upload Bukti Privat) + Trigger otomatis poin & `sp_cases`.
- **Milestone 3 — Portal Peran, Konseling BK & Analitik**: Dashboard per peran (`admin`, `guru_bk`, `wali_kelas`, `guru_wali`, `guru_mapel`, `siswa_ortu`), log pembinaan BK (`is_private_bk`), grafik analitik & filter semester, cetak rekap PDF.
- **Milestone 4 — Integrasi Google Apps Script & Hardening Akhir**: Implementasi `/api/integrations/google/issue-sp` + `gas/Code.gs` + `gas/appsscript.json` (berdasarkan skill `gas-secure-bridge`), pengujian *end-to-end*, audit RLS & Lighthouse.

### 12.2 Checklist Verifikasi Sebelum Rilis Produksi
- [ ] **Uji Negatif RLS (6 Peran)**: Terverifikasi bahwa `wali_kelas` tidak dapat membaca kelas lain, `guru_wali` hanya melihat mentee lintas kelasnya, `guru_mapel` tidak melihat catatan BK privat, dan `siswa_ortu` hanya melihat data anaknya.
- [ ] **Audit Bundle & Secret**: Tidak ada string `service_role`, `script.google.com`, atau `GAS_HMAC_SECRET` di output build client `.next/static`.
- [ ] **Uji Security Headers & CSP**: Terverifikasi seluruh header keamanan aktif di Vercel Preview/Production tanpa error CSP pada fitur kamera QR & upload Storage.
- [ ] **Uji Performa**: Lighthouse Mobile Performance `>= 90`, `LCP <= 2.5s`, `INP <= 200ms`, `CLS <= 0.1`.
- [ ] **Uji GAS End-to-End**: Signature HMAC salah/kedaluwarsa (`> 60s`) ditolak dengan `UNAUTHORIZED`/`REPLAY_EXPIRED`; `idemKey` ganda tidak mengirim 2 email/PDF; karakter `=1+1` pada input tersanitasi aman.
