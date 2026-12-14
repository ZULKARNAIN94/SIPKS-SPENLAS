-- SIPKS Migration 0003: Initial Default Rules & Sample Categories

INSERT INTO public.sp_rules (level, title, min_points, is_active)
VALUES
  (1, 'Surat Peringatan 1 (SP1)', 25, true),
  (2, 'Surat Peringatan 2 (SP2)', 50, true),
  (3, 'Surat Peringatan 3 (SP3)', 100, true)
ON CONFLICT (level) DO NOTHING;

INSERT INTO public.violation_categories (name, description, sort_order, is_active)
VALUES
  ('Kehadiran & Ketepatan Waktu', 'Keterlambatan masuk kelas/sekolah dan ketidakhadiran tanpa keterangan', 1, true),
  ('Kerapian & Seragam', 'Atribut seragam, kerapian rambut, dan kelengkapan identitas siswa', 2, true),
  ('Ketertiban & Perilaku', 'Sikap di kelas, penggunaan gawai, dan ketertiban lingkungan sekolah', 3, true),
  ('Pelanggaran Berat', 'Tindakan kekerasan, perundungan, perusakan fasilitas, atau barang terlarang', 4, true)
ON CONFLICT (name) DO NOTHING;

INSERT INTO public.academic_periods (name, start_date, end_date, is_active)
VALUES
  ('2026/2027 - Ganjil', '2026-07-13', '2026-12-18', true)
ON CONFLICT (name) DO NOTHING;
