-- SIPKS Migration 0002: Mandatory Row Level Security (RLS) & Private Storage

-- 1. Enable RLS on ALL tables (Default Deny)
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academic_periods ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.violation_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.violation_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.violation_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sp_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sp_cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.counseling_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sync_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- 2. profiles
DROP POLICY IF EXISTS profiles_select ON public.profiles;
CREATE POLICY profiles_select ON public.profiles
  FOR SELECT TO authenticated
  USING (
    id = (select auth.uid())
    OR public.get_my_role() IN ('admin', 'guru_bk')
  );

DROP POLICY IF EXISTS profiles_insert_admin ON public.profiles;
CREATE POLICY profiles_insert_admin ON public.profiles
  FOR INSERT TO authenticated
  WITH CHECK (public.get_my_role() = 'admin');

DROP POLICY IF EXISTS profiles_update ON public.profiles;
CREATE POLICY profiles_update ON public.profiles
  FOR UPDATE TO authenticated
  USING (id = (select auth.uid()) OR public.get_my_role() = 'admin')
  WITH CHECK (
    public.get_my_role() = 'admin'
    OR (id = (select auth.uid()) AND role = public.get_my_role())
  );

DROP POLICY IF EXISTS profiles_delete_admin ON public.profiles;
CREATE POLICY profiles_delete_admin ON public.profiles
  FOR DELETE TO authenticated
  USING (public.get_my_role() = 'admin');

-- 3. Master Settings Tables (academic_periods, violation_categories, violation_types, sp_rules)
DROP POLICY IF EXISTS academic_periods_select ON public.academic_periods;
CREATE POLICY academic_periods_select ON public.academic_periods
  FOR SELECT TO authenticated
  USING (public.get_my_role() IS NOT NULL);

DROP POLICY IF EXISTS academic_periods_admin_write ON public.academic_periods;
CREATE POLICY academic_periods_admin_write ON public.academic_periods
  FOR ALL TO authenticated
  USING (public.get_my_role() = 'admin')
  WITH CHECK (public.get_my_role() = 'admin');

DROP POLICY IF EXISTS violation_categories_select ON public.violation_categories;
CREATE POLICY violation_categories_select ON public.violation_categories
  FOR SELECT TO authenticated
  USING (public.get_my_role() IS NOT NULL);

DROP POLICY IF EXISTS violation_categories_admin_write ON public.violation_categories;
CREATE POLICY violation_categories_admin_write ON public.violation_categories
  FOR ALL TO authenticated
  USING (public.get_my_role() = 'admin')
  WITH CHECK (public.get_my_role() = 'admin');

DROP POLICY IF EXISTS violation_types_select ON public.violation_types;
CREATE POLICY violation_types_select ON public.violation_types
  FOR SELECT TO authenticated
  USING (public.get_my_role() IS NOT NULL);

DROP POLICY IF EXISTS violation_types_admin_write ON public.violation_types;
CREATE POLICY violation_types_admin_write ON public.violation_types
  FOR ALL TO authenticated
  USING (public.get_my_role() = 'admin')
  WITH CHECK (public.get_my_role() = 'admin');

DROP POLICY IF EXISTS sp_rules_select ON public.sp_rules;
CREATE POLICY sp_rules_select ON public.sp_rules
  FOR SELECT TO authenticated
  USING (public.get_my_role() IS NOT NULL);

DROP POLICY IF EXISTS sp_rules_admin_write ON public.sp_rules;
CREATE POLICY sp_rules_admin_write ON public.sp_rules
  FOR ALL TO authenticated
  USING (public.get_my_role() = 'admin')
  WITH CHECK (public.get_my_role() = 'admin');

-- 4. classes
DROP POLICY IF EXISTS classes_select ON public.classes;
CREATE POLICY classes_select ON public.classes
  FOR SELECT TO authenticated
  USING (
    public.get_my_role() IN ('admin', 'guru_bk', 'guru_mapel', 'guru_wali')
    OR wali_kelas_id = (select auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.students s
      WHERE s.class_id = classes.id
        AND s.parent_account_id = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS classes_admin_write ON public.classes;
CREATE POLICY classes_admin_write ON public.classes
  FOR ALL TO authenticated
  USING (public.get_my_role() = 'admin')
  WITH CHECK (public.get_my_role() = 'admin');

-- 5. students
DROP POLICY IF EXISTS students_select ON public.students;
CREATE POLICY students_select ON public.students
  FOR SELECT TO authenticated
  USING (
    -- Guru mapel perlu lookup siswa aktif saat mencatat pelanggaran cepat
    public.get_my_role() = 'guru_mapel'
    OR public.can_access_student(id)
  );

DROP POLICY IF EXISTS students_admin_write ON public.students;
CREATE POLICY students_admin_write ON public.students
  FOR ALL TO authenticated
  USING (public.get_my_role() = 'admin')
  WITH CHECK (public.get_my_role() = 'admin');

-- 6. violation_records
DROP POLICY IF EXISTS violation_records_select ON public.violation_records;
CREATE POLICY violation_records_select ON public.violation_records
  FOR SELECT TO authenticated
  USING (
    public.can_access_student(student_id)
    OR (
      public.get_my_role() = 'guru_mapel'
      AND recorded_by = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS violation_records_insert ON public.violation_records;
CREATE POLICY violation_records_insert ON public.violation_records
  FOR INSERT TO authenticated
  WITH CHECK (
    public.get_my_role() IN ('admin', 'guru_bk', 'wali_kelas', 'guru_wali', 'guru_mapel')
    AND recorded_by = (select auth.uid())
  );

DROP POLICY IF EXISTS violation_records_update ON public.violation_records;
CREATE POLICY violation_records_update ON public.violation_records
  FOR UPDATE TO authenticated
  USING (public.get_my_role() IN ('admin', 'guru_bk'))
  WITH CHECK (public.get_my_role() IN ('admin', 'guru_bk'));

DROP POLICY IF EXISTS violation_records_delete ON public.violation_records;
CREATE POLICY violation_records_delete ON public.violation_records
  FOR DELETE TO authenticated
  USING (public.get_my_role() = 'admin');

-- 7. sp_cases (INSERT hanya melalui trigger database / service_role)
DROP POLICY IF EXISTS sp_cases_select ON public.sp_cases;
CREATE POLICY sp_cases_select ON public.sp_cases
  FOR SELECT TO authenticated
  USING (
    public.get_my_role() <> 'guru_mapel'
    AND public.can_access_student(student_id)
  );

DROP POLICY IF EXISTS sp_cases_update_bk_admin ON public.sp_cases;
CREATE POLICY sp_cases_update_bk_admin ON public.sp_cases
  FOR UPDATE TO authenticated
  USING (public.get_my_role() IN ('admin', 'guru_bk'))
  WITH CHECK (public.get_my_role() IN ('admin', 'guru_bk'));

-- 8. counseling_logs
DROP POLICY IF EXISTS counseling_logs_select ON public.counseling_logs;
CREATE POLICY counseling_logs_select ON public.counseling_logs
  FOR SELECT TO authenticated
  USING (
    public.get_my_role() IN ('admin', 'guru_bk')
    OR (
      is_private_bk = false
      AND public.get_my_role() IN ('wali_kelas', 'guru_wali', 'siswa_ortu')
      AND public.can_access_student(student_id)
    )
  );

DROP POLICY IF EXISTS counseling_logs_insert ON public.counseling_logs;
CREATE POLICY counseling_logs_insert ON public.counseling_logs
  FOR INSERT TO authenticated
  WITH CHECK (
    public.get_my_role() IN ('admin', 'guru_bk')
    AND counselor_id = (select auth.uid())
  );

DROP POLICY IF EXISTS counseling_logs_update ON public.counseling_logs;
CREATE POLICY counseling_logs_update ON public.counseling_logs
  FOR UPDATE TO authenticated
  USING (
    public.get_my_role() = 'admin'
    OR (public.get_my_role() = 'guru_bk' AND counselor_id = (select auth.uid()))
  )
  WITH CHECK (
    public.get_my_role() = 'admin'
    OR (public.get_my_role() = 'guru_bk' AND counselor_id = (select auth.uid()))
  );

DROP POLICY IF EXISTS counseling_logs_delete ON public.counseling_logs;
CREATE POLICY counseling_logs_delete ON public.counseling_logs
  FOR DELETE TO authenticated
  USING (public.get_my_role() = 'admin');

-- 9. sync_jobs & audit_logs (read-only untuk admin & guru_bk; write hanya via service_role server proxy)
DROP POLICY IF EXISTS sync_jobs_select ON public.sync_jobs;
CREATE POLICY sync_jobs_select ON public.sync_jobs
  FOR SELECT TO authenticated
  USING (public.get_my_role() IN ('admin', 'guru_bk'));

DROP POLICY IF EXISTS audit_logs_select ON public.audit_logs;
CREATE POLICY audit_logs_select ON public.audit_logs
  FOR SELECT TO authenticated
  USING (public.get_my_role() IN ('admin', 'guru_bk'));

-- 10. Private Storage Bucket: violation-evidences
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'violation-evidences',
  'violation-evidences',
  false,
  2097152,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS storage_evidences_insert ON storage.objects;
CREATE POLICY storage_evidences_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'violation-evidences'
    AND public.get_my_role() IN ('admin', 'guru_bk', 'wali_kelas', 'guru_wali', 'guru_mapel')
  );

DROP POLICY IF EXISTS storage_evidences_select ON storage.objects;
CREATE POLICY storage_evidences_select ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'violation-evidences'
    AND (
      public.get_my_role() IN ('admin', 'guru_bk')
      OR owner = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS storage_evidences_delete_admin ON storage.objects;
CREATE POLICY storage_evidences_delete_admin ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'violation-evidences'
    AND public.get_my_role() = 'admin'
  );
