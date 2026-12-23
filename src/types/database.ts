export type UserRole = "admin" | "coach";

export type Specialty = string;

export type Category = string;

export type StudentStatus = "Aktif" | "Tamamlandı" | "Pasif";

export const DEFAULT_CATEGORIES: readonly string[] = [
  "DUS",
  "TUS",
  "Komite",
  "YKS",
] as const;

export const DEFAULT_SPECIALTIES: readonly string[] = [
  "DUS",
  "TUS",
  "Komite",
  "YKS",
  "Komite & YKS",
] as const;

export const STUDENT_STATUSES: readonly StudentStatus[] = [
  "Aktif",
  "Tamamlandı",
  "Pasif",
] as const;

export interface Profile {
  id: string;
  full_name: string;
  email: string;
  role: UserRole;
  specialty: Specialty | null;
  is_active: boolean;
  created_at: string;
}

export interface PricingRule {
  category: Category;
  unit_price: number;
  monthly_zoom_cap: number;
  updated_at?: string;
}

export interface Student {
  id: string;
  full_name: string;
  phone?: string;
  assigned_coach_id: string;
  category: Category;
  package_name: string;
  status: StudentStatus;
  notes: string;
  created_at: string;
  coach?: Pick<Profile, "id" | "full_name" | "email" | "specialty" | "is_active"> | null;
}

export interface StudentTransfer {
  id: string;
  student_id: string;
  from_coach_id: string | null;
  to_coach_id: string;
  transferred_by: string;
  transferred_at: string;
  note: string;
  from_coach?: Pick<Profile, "id" | "full_name"> | null;
  to_coach?: Pick<Profile, "id" | "full_name"> | null;
  actor?: Pick<Profile, "id" | "full_name"> | null;
}

export interface ZoomSession {
  id: string;
  coach_id: string;
  student_id: string;
  student_name_snapshot: string;
  session_date: string; // YYYY-MM-DD
  session_time?: string; // HH:MM (isteğe bağlı)
  billing_period: string; // YYYY-MM-15_YYYY-MM-15
  is_carryover: boolean;
  category_snapshot: Category;
  unit_price_snapshot: number;
  notes: string;
  created_at: string;
  coach?: Pick<Profile, "id" | "full_name" | "email" | "specialty" | "is_active"> | null;
  student?: Pick<
    Student,
    "id" | "full_name" | "phone" | "category" | "package_name" | "status"
  > | null;
}

export interface PayrollLock {
  billing_period: string;
  is_locked: boolean;
  locked_at: string;
  locked_by?: string | null;
}
