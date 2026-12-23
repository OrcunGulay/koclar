-- ============================================================================
-- Koçluk, Öğrenci Yönetimi ve Aylık Hakediş Platformu
-- Migration: 001_initial_schema.sql
-- Açıklama: Tablolar, indeksler, tetikleyiciler, yardımcı fonksiyonlar ve RLS politikaları
-- ============================================================================

-- Gerekli uzantılar
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ============================================================================
-- 1. TABLOLAR
-- ============================================================================

-- 1.1 Profiller (auth.users ile 1-1 ilişkili)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL CHECK (char_length(trim(full_name)) >= 2),
  email TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL DEFAULT 'coach' CHECK (role IN ('admin', 'coach')),
  specialty TEXT CHECK (
    specialty IS NULL OR char_length(trim(specialty)) >= 2
  ),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.profiles IS 'Sistem kullanıcıları (Admin ve Koç profilleri)';

-- 1.2 Ücretlendirme Kuralları ve Aylık Zoom Sınırı
CREATE TABLE IF NOT EXISTS public.pricing_rules (
  category TEXT PRIMARY KEY CHECK (char_length(trim(category)) >= 2 AND char_length(trim(category)) <= 40),
  unit_price NUMERIC(10, 2) NOT NULL CHECK (unit_price >= 0),
  monthly_zoom_cap INTEGER NOT NULL DEFAULT 4 CHECK (monthly_zoom_cap >= 1 AND monthly_zoom_cap <= 31),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.pricing_rules IS 'Kategori bazlı birim Zoom ücretleri ve aylık ödeme sınırı';

-- Varsayılan ücret kuralları
INSERT INTO public.pricing_rules (category, unit_price, monthly_zoom_cap)
VALUES
  ('DUS', 1000.00, 4),
  ('TUS', 1000.00, 4),
  ('Komite', 300.00, 4),
  ('YKS', 300.00, 4)
ON CONFLICT (category) DO NOTHING;

-- 1.3 Öğrenciler
CREATE TABLE IF NOT EXISTS public.students (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name TEXT NOT NULL CHECK (char_length(trim(full_name)) >= 2),
  phone TEXT NOT NULL DEFAULT '',
  assigned_coach_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  category TEXT NOT NULL REFERENCES public.pricing_rules(category) ON UPDATE CASCADE ON DELETE RESTRICT,
  package_name TEXT NOT NULL CHECK (char_length(trim(package_name)) >= 2),
  status TEXT NOT NULL DEFAULT 'Aktif' CHECK (status IN ('Aktif', 'Tamamlandı', 'Pasif')),
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.students IS 'Kayıtlı öğrenciler ve atanmış koç bilgileri';

-- 1.4 Öğrenci Koç Aktarım Geçmişi
CREATE TABLE IF NOT EXISTS public.student_transfers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  from_coach_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  to_coach_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  transferred_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  transferred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  note TEXT NOT NULL DEFAULT ''
);

COMMENT ON TABLE public.student_transfers IS 'Öğrenci koç değişikliği denetim kayıtları';

-- 1.5 Ödeme Dönemi Kilitleri
CREATE TABLE IF NOT EXISTS public.payroll_locks (
  billing_period TEXT PRIMARY KEY CHECK (billing_period ~ '^\d{4}-\d{2}-15_\d{4}-\d{2}-15$'),
  is_locked BOOLEAN NOT NULL DEFAULT true,
  locked_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  locked_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL
);

COMMENT ON TABLE public.payroll_locks IS '15-15 ödeme dönemlerinin kilit durumu';

-- 1.6 Zoom Görüşmeleri
CREATE TABLE IF NOT EXISTS public.zoom_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  coach_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE RESTRICT,
  student_name_snapshot TEXT NOT NULL DEFAULT '',
  session_date DATE NOT NULL,
  session_time TEXT NOT NULL DEFAULT '' CHECK (
    session_time = '' OR session_time ~ '^([01]\d|2[0-3]):[0-5]\d$'
  ),
  billing_period TEXT NOT NULL CHECK (billing_period ~ '^\d{4}-\d{2}-15_\d{4}-\d{2}-15$'),
  is_carryover BOOLEAN NOT NULL DEFAULT false,
  category_snapshot TEXT NOT NULL CHECK (char_length(trim(category_snapshot)) >= 2 AND char_length(trim(category_snapshot)) <= 40),
  unit_price_snapshot NUMERIC(10, 2) NOT NULL CHECK (unit_price_snapshot >= 0),
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- Mükerrer kayıt koruması: Aynı koç, aynı öğrenci ve aynı tarih için tek kayıt
  CONSTRAINT zoom_sessions_unique_coach_student_date UNIQUE (coach_id, student_id, session_date)
);

COMMENT ON TABLE public.zoom_sessions IS 'Koç-öğrenci Zoom görüşme ve hakediş kayıtları';

-- ============================================================================
-- 2. İNDEKSLER
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_profiles_role_active ON public.profiles(role, is_active);
CREATE INDEX IF NOT EXISTS idx_students_assigned_coach ON public.students(assigned_coach_id);
CREATE INDEX IF NOT EXISTS idx_students_category_status ON public.students(category, status);
CREATE INDEX IF NOT EXISTS idx_student_transfers_student ON public.student_transfers(student_id, transferred_at DESC);
CREATE INDEX IF NOT EXISTS idx_zoom_sessions_period ON public.zoom_sessions(billing_period);
CREATE INDEX IF NOT EXISTS idx_zoom_sessions_coach_period ON public.zoom_sessions(coach_id, billing_period);
CREATE INDEX IF NOT EXISTS idx_zoom_sessions_student_period ON public.zoom_sessions(student_id, billing_period);
CREATE INDEX IF NOT EXISTS idx_zoom_sessions_date ON public.zoom_sessions(session_date DESC);

-- ============================================================================
-- 3. YARDIMCI FONKSİYONLAR (SECURITY DEFINER)
-- ============================================================================

-- Admin kontrolü (RLS özyineleme olmadan)
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND role = 'admin'
      AND is_active = true
  );
$$;

-- Aktif koç kontrolü
CREATE OR REPLACE FUNCTION public.is_active_coach()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND role = 'coach'
      AND is_active = true
  );
$$;

-- Dönem kilit kontrolü
CREATE OR REPLACE FUNCTION public.is_period_locked(p_period TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.payroll_locks
    WHERE billing_period = p_period
      AND is_locked = true
  );
$$;

-- Tarihten 15'ten 15'e ödeme dönemi hesaplama
-- Örn: 2026-11-15 .. 2026-12-14 -> '2026-11-15_2026-12-15'
CREATE OR REPLACE FUNCTION public.compute_billing_period(p_date DATE)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_start DATE;
  v_end DATE;
BEGIN
  IF EXTRACT(DAY FROM p_date) >= 15 THEN
    v_start := make_date(EXTRACT(YEAR FROM p_date)::INT, EXTRACT(MONTH FROM p_date)::INT, 15);
    v_end := (v_start + INTERVAL '1 month')::DATE;
  ELSE
    v_end := make_date(EXTRACT(YEAR FROM p_date)::INT, EXTRACT(MONTH FROM p_date)::INT, 15);
    v_start := (v_end - INTERVAL '1 month')::DATE;
  END IF;

  RETURN to_char(v_start, 'YYYY-MM-DD') || '_' || to_char(v_end, 'YYYY-MM-DD');
END;
$$;

-- ============================================================================
-- 4. TETİKLEYİCİLER (SNAPSHOT BÜTÜNLÜĞÜ & KİLİT KORUMASI)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.handle_zoom_session_write()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_student RECORD;
  v_rule RECORD;
  v_is_admin BOOLEAN;
BEGIN
  -- auth.uid() NULL ise (örn. service_role / SQL migration / seed) admin kabul et
  v_is_admin := (auth.uid() IS NULL) OR public.is_admin();

  SELECT id, full_name, category, assigned_coach_id
    INTO v_student
    FROM public.students
   WHERE id = NEW.student_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Öğrenci bulunamadı.' USING ERRCODE = 'P0002';
  END IF;

  IF TG_OP = 'INSERT' THEN
    -- Öğrenci adı snapshot'ı (aktarım sonrası eski koçun geçmişinde ismin görünmesi için)
    IF NEW.student_name_snapshot IS NULL OR trim(NEW.student_name_snapshot) = '' THEN
      NEW.student_name_snapshot := v_student.full_name;
    END IF;

    IF NOT v_is_admin THEN
      -- Koç yalnızca kendi adına, kendi öğrencisine ve devir olmayan kayıt girebilir
      IF v_student.assigned_coach_id <> auth.uid() THEN
        RAISE EXCEPTION 'Yalnızca size atanmış öğrenciler için görüşme ekleyebilirsiniz.'
          USING ERRCODE = '42501';
      END IF;

      NEW.coach_id := auth.uid();
      NEW.is_carryover := false;
      NEW.billing_period := public.compute_billing_period(NEW.session_date);
      NEW.category_snapshot := v_student.category;

      SELECT unit_price INTO v_rule
        FROM public.pricing_rules
       WHERE category = NEW.category_snapshot;

      IF NOT FOUND THEN
        RAISE EXCEPTION 'Kategori için ücret kuralı bulunamadı: %', NEW.category_snapshot;
      END IF;

      NEW.unit_price_snapshot := v_rule.unit_price;

      IF public.is_period_locked(NEW.billing_period) THEN
        RAISE EXCEPTION 'Bu ödeme dönemi kilitlenmiştir; yeni kayıt eklenemez.'
          USING ERRCODE = '42501';
      END IF;
    ELSE
      -- Admin eklerken eksik snapshot alanlarını otomatik tamamla
      IF NEW.billing_period IS NULL OR trim(NEW.billing_period) = '' THEN
        NEW.billing_period := public.compute_billing_period(NEW.session_date);
      END IF;

      IF NEW.category_snapshot IS NULL OR trim(NEW.category_snapshot) = '' THEN
        NEW.category_snapshot := v_student.category;
      END IF;

      IF NEW.unit_price_snapshot IS NULL THEN
        SELECT unit_price INTO v_rule
          FROM public.pricing_rules
         WHERE category = NEW.category_snapshot;
        NEW.unit_price_snapshot := COALESCE(v_rule.unit_price, 0);
      END IF;
    END IF;

  ELSIF TG_OP = 'UPDATE' THEN
    IF NOT v_is_admin THEN
      IF OLD.coach_id <> auth.uid() THEN
        RAISE EXCEPTION 'Yalnızca kendi görüşme kayıtlarınızı düzenleyebilirsiniz.'
          USING ERRCODE = '42501';
      END IF;

      IF public.is_period_locked(OLD.billing_period) THEN
        RAISE EXCEPTION 'Kilitli dönemdeki görüşme kayıtları düzenlenemez.'
          USING ERRCODE = '42501';
      END IF;

      -- Koç korumalı alanları değiştiremez
      NEW.coach_id := OLD.coach_id;
      NEW.student_id := OLD.student_id;
      NEW.student_name_snapshot := OLD.student_name_snapshot;
      NEW.is_carryover := OLD.is_carryover;
      NEW.category_snapshot := OLD.category_snapshot;
      NEW.unit_price_snapshot := OLD.unit_price_snapshot;
      NEW.billing_period := public.compute_billing_period(NEW.session_date);

      IF public.is_period_locked(NEW.billing_period) THEN
        RAISE EXCEPTION 'Hedef ödeme dönemi kilitlenmiştir; tarih bu döneme taşınamaz.'
          USING ERRCODE = '42501';
      END IF;
    ELSE
      IF NEW.student_name_snapshot IS NULL OR trim(NEW.student_name_snapshot) = '' THEN
        NEW.student_name_snapshot := v_student.full_name;
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_zoom_sessions_before_write ON public.zoom_sessions;
CREATE TRIGGER trg_zoom_sessions_before_write
  BEFORE INSERT OR UPDATE ON public.zoom_sessions
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_zoom_session_write();

-- pricing_rules.updated_at otomatik güncelleme
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_pricing_rules_updated_at ON public.pricing_rules;
CREATE TRIGGER trg_pricing_rules_updated_at
  BEFORE UPDATE ON public.pricing_rules
  FOR EACH ROW
  EXECUTE FUNCTION public.touch_updated_at();

-- ============================================================================
-- 5. ATOMİK ÖĞRENCİ KOÇ AKTARIM RPC FONKSİYONU
-- ============================================================================

CREATE OR REPLACE FUNCTION public.transfer_student(
  p_student_id UUID,
  p_to_coach_id UUID,
  p_note TEXT DEFAULT ''
)
RETURNS public.student_transfers
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_student RECORD;
  v_target_coach RECORD;
  v_transfer public.student_transfers;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Öğrenci aktarım yetkisi yalnızca yöneticilere aittir.'
      USING ERRCODE = '42501';
  END IF;

  SELECT id, assigned_coach_id, full_name
    INTO v_student
    FROM public.students
   WHERE id = p_student_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Öğrenci bulunamadı.' USING ERRCODE = 'P0002';
  END IF;

  IF v_student.assigned_coach_id = p_to_coach_id THEN
    RAISE EXCEPTION 'Öğrenci zaten seçilen koça atanmış durumda.' USING ERRCODE = '22023';
  END IF;

  SELECT id, role, is_active
    INTO v_target_coach
    FROM public.profiles
   WHERE id = p_to_coach_id;

  IF NOT FOUND OR v_target_coach.role <> 'coach' THEN
    RAISE EXCEPTION 'Hedef kullanıcı geçerli bir koç değil.' USING ERRCODE = '22023';
  END IF;

  IF NOT v_target_coach.is_active THEN
    RAISE EXCEPTION 'Pasif durumdaki bir koça öğrenci aktarılamaz.' USING ERRCODE = '22023';
  END IF;

  -- Geçmiş zoom_sessions kayıtlarına DOKUNULMAZ (eski koçun hakedişinde kalır).
  UPDATE public.students
     SET assigned_coach_id = p_to_coach_id
   WHERE id = p_student_id;

  INSERT INTO public.student_transfers (
    student_id,
    from_coach_id,
    to_coach_id,
    transferred_by,
    note
  )
  VALUES (
    p_student_id,
    v_student.assigned_coach_id,
    p_to_coach_id,
    auth.uid(),
    COALESCE(p_note, '')
  )
  RETURNING * INTO v_transfer;

  RETURN v_transfer;
END;
$$;

-- ============================================================================
-- 6. ROW LEVEL SECURITY (RLS) POLİTİKALARI
-- ============================================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pricing_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_transfers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payroll_locks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.zoom_sessions ENABLE ROW LEVEL SECURITY;

-- 6.1 profiles
DROP POLICY IF EXISTS "profiles_select_self_or_admin" ON public.profiles;
CREATE POLICY "profiles_select_self_or_admin"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "profiles_insert_admin_only" ON public.profiles;
CREATE POLICY "profiles_insert_admin_only"
  ON public.profiles FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "profiles_update_admin_only" ON public.profiles;
CREATE POLICY "profiles_update_admin_only"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "profiles_delete_admin_only" ON public.profiles;
CREATE POLICY "profiles_delete_admin_only"
  ON public.profiles FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- 6.2 pricing_rules
DROP POLICY IF EXISTS "pricing_rules_select_authenticated" ON public.pricing_rules;
CREATE POLICY "pricing_rules_select_authenticated"
  ON public.pricing_rules FOR SELECT
  TO authenticated
  USING (public.is_admin() OR public.is_active_coach());

DROP POLICY IF EXISTS "pricing_rules_manage_admin_only" ON public.pricing_rules;
CREATE POLICY "pricing_rules_manage_admin_only"
  ON public.pricing_rules FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 6.3 students (Koç yalnızca kendisine atanmış öğrencileri okuyabilir)
DROP POLICY IF EXISTS "students_select_admin_or_assigned_coach" ON public.students;
CREATE POLICY "students_select_admin_or_assigned_coach"
  ON public.students FOR SELECT
  TO authenticated
  USING (
    public.is_admin()
    OR (public.is_active_coach() AND assigned_coach_id = auth.uid())
  );

DROP POLICY IF EXISTS "students_insert_admin_only" ON public.students;
CREATE POLICY "students_insert_admin_only"
  ON public.students FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "students_update_admin_only" ON public.students;
CREATE POLICY "students_update_admin_only"
  ON public.students FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "students_delete_admin_only" ON public.students;
CREATE POLICY "students_delete_admin_only"
  ON public.students FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- 6.4 student_transfers (Sadece Admin)
DROP POLICY IF EXISTS "student_transfers_admin_only" ON public.student_transfers;
CREATE POLICY "student_transfers_admin_only"
  ON public.student_transfers FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 6.5 payroll_locks (Okuma: giriş yapmış aktif kullanıcılar; Yazma: sadece Admin)
DROP POLICY IF EXISTS "payroll_locks_select_authenticated" ON public.payroll_locks;
CREATE POLICY "payroll_locks_select_authenticated"
  ON public.payroll_locks FOR SELECT
  TO authenticated
  USING (public.is_admin() OR public.is_active_coach());

DROP POLICY IF EXISTS "payroll_locks_manage_admin_only" ON public.payroll_locks;
CREATE POLICY "payroll_locks_manage_admin_only"
  ON public.payroll_locks FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 6.6 zoom_sessions (Katı koç izolasyonu + dönem kilidi koruması)
DROP POLICY IF EXISTS "zoom_sessions_select_admin_or_own" ON public.zoom_sessions;
CREATE POLICY "zoom_sessions_select_admin_or_own"
  ON public.zoom_sessions FOR SELECT
  TO authenticated
  USING (
    public.is_admin()
    OR (public.is_active_coach() AND coach_id = auth.uid())
  );

DROP POLICY IF EXISTS "zoom_sessions_insert_admin_or_own_unlocked" ON public.zoom_sessions;
CREATE POLICY "zoom_sessions_insert_admin_or_own_unlocked"
  ON public.zoom_sessions FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_admin()
    OR (
      public.is_active_coach()
      AND coach_id = auth.uid()
      AND is_carryover = false
      AND NOT public.is_period_locked(billing_period)
      AND EXISTS (
        SELECT 1 FROM public.students s
        WHERE s.id = student_id
          AND s.assigned_coach_id = auth.uid()
      )
    )
  );

DROP POLICY IF EXISTS "zoom_sessions_update_admin_or_own_unlocked" ON public.zoom_sessions;
CREATE POLICY "zoom_sessions_update_admin_or_own_unlocked"
  ON public.zoom_sessions FOR UPDATE
  TO authenticated
  USING (
    public.is_admin()
    OR (
      public.is_active_coach()
      AND coach_id = auth.uid()
      AND NOT public.is_period_locked(billing_period)
    )
  )
  WITH CHECK (
    public.is_admin()
    OR (
      public.is_active_coach()
      AND coach_id = auth.uid()
      AND NOT public.is_period_locked(billing_period)
    )
  );

DROP POLICY IF EXISTS "zoom_sessions_delete_admin_or_own_unlocked" ON public.zoom_sessions;
CREATE POLICY "zoom_sessions_delete_admin_or_own_unlocked"
  ON public.zoom_sessions FOR DELETE
  TO authenticated
  USING (
    public.is_admin()
    OR (
      public.is_active_coach()
      AND coach_id = auth.uid()
      AND NOT public.is_period_locked(billing_period)
    )
  );

-- ============================================================================
-- 7. ROL İZİNLERİ (GRANTS — RLS POLİTİKALARIYLA BİRLİKTE ÇALIŞIR)
-- ============================================================================

GRANT USAGE ON SCHEMA public TO authenticated, service_role;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.pricing_rules TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.students TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.student_transfers TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.payroll_locks TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.zoom_sessions TO authenticated, service_role;

GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_active_coach() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_period_locked(TEXT) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.compute_billing_period(DATE) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.transfer_student(UUID, UUID, TEXT) TO authenticated, service_role;
