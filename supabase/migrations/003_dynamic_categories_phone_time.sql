-- ============================================================================
-- Migration: 003_dynamic_categories_phone_time.sql
-- Açıklama:
--   1. Admin'in yeni kategori ekleyebilmesi için sabit kategori CHECK kısıtlarının
--      kaldırılması ve students.category -> pricing_rules.category FK bağlantısı
--   2. Öğrenciler için telefon numarası (students.phone) alanı
--   3. Zoom görüşmeleri için görüşme saati (zoom_sessions.session_time) alanı
-- ============================================================================

-- 1. Sabit kategori ve uzmanlık CHECK kısıtlarını güvenle kaldır
DO $$
DECLARE
  v_con RECORD;
BEGIN
  FOR v_con IN
    SELECT conname, conrelid::regclass AS tbl
    FROM pg_constraint
    WHERE contype = 'c'
      AND conrelid IN (
        'public.pricing_rules'::regclass,
        'public.students'::regclass,
        'public.zoom_sessions'::regclass,
        'public.profiles'::regclass
      )
      AND (
        pg_get_constraintdef(oid) ILIKE '%Komite%'
        OR pg_get_constraintdef(oid) ILIKE '%DUS%'
      )
  LOOP
    EXECUTE format('ALTER TABLE %s DROP CONSTRAINT IF EXISTS %I', v_con.tbl, v_con.conname);
  END LOOP;
END $$;

-- Yeni dinamik kategori kısıtları
ALTER TABLE public.pricing_rules
  DROP CONSTRAINT IF EXISTS pricing_rules_category_nonempty,
  ADD CONSTRAINT pricing_rules_category_nonempty
    CHECK (char_length(trim(category)) >= 2 AND char_length(trim(category)) <= 40);

ALTER TABLE public.zoom_sessions
  DROP CONSTRAINT IF EXISTS zoom_sessions_category_snapshot_nonempty,
  ADD CONSTRAINT zoom_sessions_category_snapshot_nonempty
    CHECK (char_length(trim(category_snapshot)) >= 2 AND char_length(trim(category_snapshot)) <= 40);

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_specialty_valid,
  ADD CONSTRAINT profiles_specialty_valid
    CHECK (specialty IS NULL OR char_length(trim(specialty)) >= 2);

-- students.category alanını pricing_rules.category'ye bağla (dinamik kategori bütünlüğü)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'students_category_fkey'
  ) THEN
    ALTER TABLE public.students
      ADD CONSTRAINT students_category_fkey
      FOREIGN KEY (category)
      REFERENCES public.pricing_rules(category)
      ON UPDATE CASCADE
      ON DELETE RESTRICT;
  END IF;
END $$;

-- 2. Öğrenci telefon numarası
ALTER TABLE public.students
  ADD COLUMN IF NOT EXISTS phone TEXT NOT NULL DEFAULT '';

COMMENT ON COLUMN public.students.phone IS 'Öğrenci iletişim telefon numarası';

-- 3. Zoom görüşme saati (HH:MM formatı, örn. 19:30)
ALTER TABLE public.zoom_sessions
  ADD COLUMN IF NOT EXISTS session_time TEXT NOT NULL DEFAULT '';

ALTER TABLE public.zoom_sessions
  DROP CONSTRAINT IF EXISTS zoom_sessions_time_format,
  ADD CONSTRAINT zoom_sessions_time_format
    CHECK (session_time = '' OR session_time ~ '^([01]\d|2[0-3]):[0-5]\d$');

COMMENT ON COLUMN public.zoom_sessions.session_time IS 'Görüşme saati (HH:MM)';
