-- ============================================================================
-- Migration: 002_grant_permissions.sql
-- Açıklama: authenticated ve service_role rolleri için tablo ve RPC izinleri
-- Not: Tüm tablolarda RLS aktif olduğundan authenticated kullanıcılar yalnızca
--      kendi RLS politikalarının izin verdiği satırlara erişebilir.
-- ============================================================================

GRANT USAGE ON SCHEMA public TO authenticated, service_role;

-- Anonim (giriş yapmamış) erişimi kesin olarak kapat
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;

-- Giriş yapmış (RLS'e tabi) ve sunucu (service_role) rollerine tablo izinleri
GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.pricing_rules TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.students TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.student_transfers TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.payroll_locks TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.zoom_sessions TO authenticated, service_role;

GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated, service_role;

-- Yardımcı fonksiyon ve RPC izinleri
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_active_coach() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_period_locked(TEXT) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.compute_billing_period(DATE) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.transfer_student(UUID, UUID, TEXT) TO authenticated, service_role;
