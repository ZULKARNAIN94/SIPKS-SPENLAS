-- SIPKS Migration 0001: Core Schema, Indexes, Functions & Triggers
-- Stack: Supabase PostgreSQL + Supavisor

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- 1. Enums
DO $$ BEGIN
  CREATE TYPE public.app_role AS ENUM (
    'admin',
    'guru_bk',
    'wali_kelas',
    'guru_wali',
    'guru_mapel',
    'siswa_ortu'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.sp_status AS ENUM ('pending_review', 'issued', 'resolved');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.sync_job_type AS ENUM ('generate_sp_pdf', 'send_sp_email');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.sync_job_status AS ENUM ('pending', 'processing', 'completed', 'queued_retry', 'failed');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 2. Tables

CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL,
  role public.app_role NOT NULL,
  email text NOT NULL UNIQUE,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);
CREATE INDEX IF NOT EXISTS idx_profiles_active ON public.profiles(is_active);

CREATE TABLE IF NOT EXISTS public.academic_periods (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  start_date date NOT NULL,
  end_date date NOT NULL,
  is_active boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_period_dates CHECK (end_date >= start_date)
);

-- Hanya satu academic_period yang aktif pada satu waktu
CREATE UNIQUE INDEX IF NOT EXISTS uq_academic_periods_single_active
  ON public.academic_periods(is_active)
  WHERE is_active = true;

CREATE TABLE IF NOT EXISTS public.classes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  grade_level smallint NOT NULL CHECK (grade_level BETWEEN 1 AND 12),
  wali_kelas_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  academic_period_id uuid REFERENCES public.academic_periods(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_classes_wali_kelas ON public.classes(wali_kelas_id);
CREATE INDEX IF NOT EXISTS idx_classes_period ON public.classes(academic_period_id);

CREATE TABLE IF NOT EXISTS public.students (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nis text NOT NULL UNIQUE,
  qr_token text NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(16), 'hex'),
  full_name text NOT NULL,
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE RESTRICT,
  guru_wali_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  parent_account_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  parent_email text,
  parent_name text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_students_class_id ON public.students(class_id);
CREATE INDEX IF NOT EXISTS idx_students_guru_wali_id ON public.students(guru_wali_id);
CREATE INDEX IF NOT EXISTS idx_students_parent_account_id ON public.students(parent_account_id);
CREATE INDEX IF NOT EXISTS idx_students_active ON public.students(is_active);
CREATE INDEX IF NOT EXISTS idx_students_full_name_trgm ON public.students USING GIN (full_name gin_trgm_ops);

CREATE TABLE IF NOT EXISTS public.violation_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  description text,
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_violation_categories_active ON public.violation_categories(is_active, sort_order);

CREATE TABLE IF NOT EXISTS public.violation_types (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id uuid NOT NULL REFERENCES public.violation_categories(id) ON DELETE RESTRICT,
  code text NOT NULL UNIQUE,
  name text NOT NULL,
  points smallint NOT NULL CHECK (points > 0),
  description text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_violation_types_category ON public.violation_types(category_id);
CREATE INDEX IF NOT EXISTS idx_violation_types_active ON public.violation_types(is_active);

CREATE TABLE IF NOT EXISTS public.violation_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_request_id uuid NOT NULL UNIQUE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE RESTRICT,
  academic_period_id uuid NOT NULL REFERENCES public.academic_periods(id) ON DELETE RESTRICT,
  violation_type_id uuid NOT NULL REFERENCES public.violation_types(id) ON DELETE RESTRICT,
  points_snapshot smallint NOT NULL CHECK (points_snapshot > 0),
  occurred_at timestamptz NOT NULL DEFAULT now(),
  notes text,
  evidence_path text,
  recorded_by uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_vr_student_period ON public.violation_records(student_id, academic_period_id);
CREATE INDEX IF NOT EXISTS idx_vr_period ON public.violation_records(academic_period_id);
CREATE INDEX IF NOT EXISTS idx_vr_recorded_by ON public.violation_records(recorded_by);
CREATE INDEX IF NOT EXISTS idx_vr_keyset_occurred ON public.violation_records(occurred_at DESC, id DESC);

CREATE TABLE IF NOT EXISTS public.sp_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  level smallint NOT NULL UNIQUE CHECK (level IN (1, 2, 3)),
  title text NOT NULL,
  min_points integer NOT NULL CHECK (min_points > 0),
  gdocs_template_id text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.sp_cases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE RESTRICT,
  academic_period_id uuid NOT NULL REFERENCES public.academic_periods(id) ON DELETE RESTRICT,
  sp_level smallint NOT NULL CHECK (sp_level IN (1, 2, 3)),
  total_points_at_trigger integer NOT NULL CHECK (total_points_at_trigger > 0),
  status public.sp_status NOT NULL DEFAULT 'pending_review',
  letter_number text,
  gdrive_file_id text,
  gdrive_pdf_url text,
  issued_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  issued_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_sp_case_student_period_level UNIQUE (student_id, academic_period_id, sp_level)
);

CREATE INDEX IF NOT EXISTS idx_sp_cases_student ON public.sp_cases(student_id);
CREATE INDEX IF NOT EXISTS idx_sp_cases_period_status ON public.sp_cases(academic_period_id, status);

CREATE TABLE IF NOT EXISTS public.counseling_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE RESTRICT,
  sp_case_id uuid REFERENCES public.sp_cases(id) ON DELETE SET NULL,
  counselor_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE RESTRICT,
  session_date timestamptz NOT NULL DEFAULT now(),
  summary text NOT NULL,
  follow_up_plan text,
  is_private_bk boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_counseling_student ON public.counseling_logs(student_id, session_date DESC);
CREATE INDEX IF NOT EXISTS idx_counseling_counselor ON public.counseling_logs(counselor_id);

CREATE TABLE IF NOT EXISTS public.sync_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  idempotency_key uuid NOT NULL UNIQUE,
  job_type public.sync_job_type NOT NULL,
  target_sp_case_id uuid NOT NULL REFERENCES public.sp_cases(id) ON DELETE CASCADE,
  status public.sync_job_status NOT NULL DEFAULT 'pending',
  attempts smallint NOT NULL DEFAULT 0,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sync_jobs_case ON public.sync_jobs(target_sp_case_id);
CREATE INDEX IF NOT EXISTS idx_sync_jobs_status ON public.sync_jobs(status, updated_at DESC);

CREATE TABLE IF NOT EXISTS public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id uuid,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_actor ON public.audit_logs(actor_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON public.audit_logs(created_at DESC);

-- 3. Helper Functions (SECURITY DEFINER + pinned search_path)

CREATE OR REPLACE FUNCTION public.get_my_role()
RETURNS public.app_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid() AND is_active = true;
$$;

CREATE OR REPLACE FUNCTION public.can_access_student(p_student_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.students s
    JOIN public.classes c ON c.id = s.class_id
    JOIN public.profiles p ON p.id = auth.uid() AND p.is_active = true
    WHERE s.id = p_student_id
      AND (
        p.role IN ('admin', 'guru_bk')
        OR (p.role = 'wali_kelas' AND c.wali_kelas_id = p.id)
        OR (p.role = 'guru_wali' AND s.guru_wali_id = p.id)
        OR (p.role = 'siswa_ortu' AND s.parent_account_id = p.id)
      )
  );
$$;

-- 4. Triggers: Enforce points_snapshot, active period, and auto-create sp_cases

CREATE OR REPLACE FUNCTION public.fn_before_violation_record_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_points smallint;
  v_type_active boolean;
  v_student_active boolean;
  v_active_period_id uuid;
BEGIN
  -- Pastikan recorded_by terikat ke auth.uid() bila dipanggil dari sesi user
  IF auth.uid() IS NOT NULL THEN
    NEW.recorded_by := auth.uid();
  END IF;

  -- Verifikasi siswa aktif
  SELECT is_active INTO v_student_active
  FROM public.students
  WHERE id = NEW.student_id;

  IF v_student_active IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'Student not found or inactive';
  END IF;

  -- Ambil points_snapshot asli dari master violation_types (anti-tampering client)
  SELECT points, is_active INTO v_points, v_type_active
  FROM public.violation_types
  WHERE id = NEW.violation_type_id;

  IF v_points IS NULL OR v_type_active IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'Violation type not found or inactive';
  END IF;

  NEW.points_snapshot := v_points;

  -- Gunakan academic_period aktif jika tidak diisi
  IF NEW.academic_period_id IS NULL THEN
    SELECT id INTO v_active_period_id
    FROM public.academic_periods
    WHERE is_active = true
    LIMIT 1;

    IF v_active_period_id IS NULL THEN
      RAISE EXCEPTION 'No active academic period configured';
    END IF;

    NEW.academic_period_id := v_active_period_id;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_before_violation_record_insert ON public.violation_records;
CREATE TRIGGER trg_before_violation_record_insert
  BEFORE INSERT ON public.violation_records
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_before_violation_record_insert();

CREATE OR REPLACE FUNCTION public.fn_after_violation_record_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_total_points integer;
  v_rule RECORD;
BEGIN
  SELECT COALESCE(SUM(points_snapshot), 0)::integer
  INTO v_total_points
  FROM public.violation_records
  WHERE student_id = NEW.student_id
    AND academic_period_id = NEW.academic_period_id;

  FOR v_rule IN
    SELECT level, min_points
    FROM public.sp_rules
    WHERE is_active = true
      AND min_points <= v_total_points
    ORDER BY level ASC
  LOOP
    INSERT INTO public.sp_cases (
      student_id,
      academic_period_id,
      sp_level,
      total_points_at_trigger,
      status
    )
    VALUES (
      NEW.student_id,
      NEW.academic_period_id,
      v_rule.level,
      v_total_points,
      'pending_review'
    )
    ON CONFLICT (student_id, academic_period_id, sp_level) DO NOTHING;
  END LOOP;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_after_violation_record_insert ON public.violation_records;
CREATE TRIGGER trg_after_violation_record_insert
  AFTER INSERT ON public.violation_records
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_after_violation_record_insert();
