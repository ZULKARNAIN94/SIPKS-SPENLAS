# Panduan Setup Google Apps Script Bridge (SIPKS — Milestone 4)

Integrasi Google Apps Script (GAS) di SIPKS dibatasi **khusus** untuk:
1. Membuat dokumen PDF **Surat Peringatan (SP1–SP3)** dari template Google Docs ke Google Drive.
2. Mengirim email notifikasi resmi sekolah via **Gmail Workspace**.

---

## Langkah 1 — Buat Project Apps Script Baru
1. Buka [script.google.com](https://script.google.com) menggunakan akun Google Workspace / layanan tata usaha sekolah.
2. Klik **New Project** dan beri nama `SIPKS GAS Bridge`.
3. Di menu **Project Settings** (ikon gerigi), centang **Show "appsscript.json" manifest file in editor**.
4. Salin isi [`gas/appsscript.json`](./appsscript.json) ke file `appsscript.json` di editor Apps Script.
5. Salin isi [`gas/Code.gs`](./Code.gs) ke file `Code.gs` di editor Apps Script, lalu simpan (**Ctrl+S**).

---

## Langkah 2 — Siapkan Template Google Docs & Folder Drive
1. Di editor Apps Script, pilih fungsi **`createStarterTemplates`** pada dropdown toolbar, lalu klik **Run**.
2. Setujui izin akses (`documents`, `drive` yang diwajibkan oleh layanan `DriveApp`, dan `gmail.send` khusus kirim email).
3. Fungsi ini otomatis membuat folder `SIPKS - Arsip Surat Peringatan` + file `SIPKS - Template Surat Peringatan (SP)` di Google Drive Anda serta menyimpan `TARGET_DRIVE_FOLDER_ID` dan `DEFAULT_SP_TEMPLATE_ID` ke **Script Properties**.  
   *(Anda bebas mengedit tata letak kop sekolah/logo di file template Google Docs tersebut selama placeholder `{{nama_siswa}}`, `{{nis}}`, dll. tetap dipertahankan).*

---

## Langkah 3 — Atur `GAS_HMAC_SECRET`
1. Buat string acak 32+ byte (contoh lewat PowerShell):
   ```powershell
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
2. Di Apps Script **Project Settings → Script Properties → Add script property**:
   - Property: `GAS_HMAC_SECRET`
   - Value: *(tempel hasil hex acak tadi)*
3. Simpan nilai yang **sama persis** di `.env.local` (dan Vercel Environment Variables) sebagai `GAS_HMAC_SECRET`.

---

## Langkah 4 — Deploy sebagai Web App
1. Klik **Deploy → New deployment** → pilih tipe **Web app**.
2. Isi konfigurasi:
   - **Execute as**: `Me` (akun layanan sekolah)
   - **Who has access**: `Anyone` *(aman karena setiap request divalidasi dengan HMAC-SHA256 + anti-replay `±60s` di baris awal `doPost(e)`)*
3. Klik **Deploy**, lalu salin **Web app URL** (`https://script.google.com/macros/s/.../exec`).
4. Tempel URL tersebut ke `.env.local` dan Vercel Environment Variables sebagai `GAS_WEBAPP_URL`.

---

## Langkah 5 — Uji Koneksi dari SIPKS
1. Jalankan aplikasi (`npm.cmd run dev`), login sebagai **Admin**, lalu buka `/settings/rules`.
2. Klik tombol **Uji Koneksi GAS (Ping HMAC)** untuk memastikan handshake server proxy ↔ Google Apps Script berhasil.
