export type AppRole =
  | "admin"
  | "guru_bk"
  | "wali_kelas"
  | "guru_wali"
  | "guru_mapel"
  | "siswa_ortu";

export type SpStatus = "pending_review" | "issued" | "resolved";

export type SyncJobType = "generate_sp_pdf" | "send_sp_email";

export type SyncJobStatus =
  | "pending"
  | "processing"
  | "completed"
  | "queued_retry"
  | "failed";

export interface Profile {
  id: string;
  full_name: string;
  role: AppRole;
  email: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface AcademicPeriod {
  id: string;
  name: string;
  start_date: string;
  end_date: string;
  is_active: boolean;
}

export interface ClassRoom {
  id: string;
  name: string;
  grade_level: number;
  wali_kelas_id: string | null;
  academic_period_id: string | null;
  wali_kelas?: { id: string; full_name: string; email: string } | null;
}

export interface StudentRow {
  id: string;
  nis: string;
  qr_token: string;
  full_name: string;
  class_id: string;
  guru_wali_id: string | null;
  parent_account_id: string | null;
  parent_email: string | null;
  parent_name: string | null;
  is_active: boolean;
  classes?: { id: string; name: string; grade_level: number } | null;
  guru_wali?: { id: string; full_name: string } | null;
}

export interface ViolationCategory {
  id: string;
  name: string;
  description: string | null;
  sort_order: number;
  is_active: boolean;
}

export interface ViolationType {
  id: string;
  category_id: string;
  code: string;
  name: string;
  points: number;
  description: string | null;
  is_active: boolean;
}

export interface SpRule {
  id: string;
  level: 1 | 2 | 3;
  title: string;
  min_points: number;
  gdocs_template_id: string | null;
  is_active: boolean;
}

export interface ViolationRecordItem {
  id: string;
  student_id: string;
  academic_period_id: string;
  violation_type_id: string;
  points_snapshot: number;
  occurred_at: string;
  notes: string | null;
  evidence_path: string | null;
  recorded_by: string;
  student?: {
    id: string;
    nis: string;
    full_name: string;
    classes?: { name: string } | null;
  } | null;
  violation_type?: {
    id: string;
    code: string;
    name: string;
    category?: { name: string } | null;
  } | null;
  recorder?: { full_name: string } | null;
}
