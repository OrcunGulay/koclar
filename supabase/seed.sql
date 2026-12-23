-- ============================================================================
-- Başlangıç Örnek Verisi (Seed) — 1 Admin + 2 Koç + Örnek Öğrenci & Görüşmeler
-- ============================================================================
-- NOT: Supabase Auth kullanıcılarını güvenli şekilde oluşturmak için önerilen
-- yöntem `npm run seed` (scripts/seed.ts) komutunu çalıştırmaktır.
--
-- Eğer doğrudan Supabase SQL Editor üzerinden seed atmak isterseniz, bu dosya
-- auth.users ve auth.identities tablolarına da uyumlu şekilde örnek hesapları
-- oluşturur:
--   1. Admin : admin@koclukplatformu.com   / Admin123!
--   2. Koç 1 : zeynep.yilmaz@koclukplatformu.com / Koc12345!
--   3. Koç 2 : emre.demir@koclukplatformu.com    / Koc12345!
-- ============================================================================

DO $$
DECLARE
  v_admin_id UUID := '11111111-1111-4111-8111-111111111111';
  v_coach1_id UUID := '22222222-2222-4222-8222-222222222222';
  v_coach2_id UUID := '33333333-3333-4333-8333-333333333333';

  v_st1 UUID := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
  v_st2 UUID := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2';
  v_st3 UUID := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3';
  v_st4 UUID := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa4';
  v_st5 UUID := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa5';
  v_st6 UUID := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa6';
BEGIN
  -- 1. Auth kullanıcıları (zaten yoksa ekle)
  INSERT INTO auth.users (
    id, instance_id, aud, role, email, encrypted_password,
    email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
    created_at, updated_at, confirmation_token, email_change, email_change_token_new, recovery_token
  )
  VALUES
    (
      v_admin_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
      'admin@koclukplatformu.com', crypt('Admin123!', gen_salt('bf')),
      now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Sistem Yöneticisi"}',
      now(), now(), '', '', '', ''
    ),
    (
      v_coach1_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
      'zeynep.yilmaz@koclukplatformu.com', crypt('Koc12345!', gen_salt('bf')),
      now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Dr. Zeynep Yılmaz"}',
      now(), now(), '', '', '', ''
    ),
    (
      v_coach2_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
      'emre.demir@koclukplatformu.com', crypt('Koc12345!', gen_salt('bf')),
      now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Emre Demir"}',
      now(), now(), '', '', '', ''
    )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO auth.identities (
    id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at
  )
  VALUES
    (
      gen_random_uuid(), v_admin_id,
      jsonb_build_object('sub', v_admin_id::text, 'email', 'admin@koclukplatformu.com'),
      'email', v_admin_id::text, now(), now(), now()
    ),
    (
      gen_random_uuid(), v_coach1_id,
      jsonb_build_object('sub', v_coach1_id::text, 'email', 'zeynep.yilmaz@koclukplatformu.com'),
      'email', v_coach1_id::text, now(), now(), now()
    ),
    (
      gen_random_uuid(), v_coach2_id,
      jsonb_build_object('sub', v_coach2_id::text, 'email', 'emre.demir@koclukplatformu.com'),
      'email', v_coach2_id::text, now(), now(), now()
    )
  ON CONFLICT DO NOTHING;

  -- 2. Profiller
  INSERT INTO public.profiles (id, full_name, email, role, specialty, is_active)
  VALUES
    (v_admin_id, 'Sistem Yöneticisi', 'admin@koclukplatformu.com', 'admin', NULL, true),
    (v_coach1_id, 'Dr. Zeynep Yılmaz', 'zeynep.yilmaz@koclukplatformu.com', 'coach', 'DUS', true),
    (v_coach2_id, 'Emre Demir', 'emre.demir@koclukplatformu.com', 'coach', 'Komite & YKS', true)
  ON CONFLICT (id) DO NOTHING;

  -- 3. Ücretlendirme Kuralları
  INSERT INTO public.pricing_rules (category, unit_price, monthly_zoom_cap)
  VALUES
    ('DUS', 1000.00, 4),
    ('TUS', 1000.00, 4),
    ('Komite', 300.00, 4),
    ('YKS', 300.00, 4)
  ON CONFLICT (category) DO NOTHING;

  -- 4. Öğrenciler
  INSERT INTO public.students (id, full_name, assigned_coach_id, category, package_name, status, notes)
  VALUES
    (v_st1, 'Ahmet Kaya', v_coach1_id, 'DUS', 'DUS 6 AY', 'Aktif', 'Haftalık deneme analizi yapılıyor.'),
    (v_st2, 'Selin Arslan', v_coach1_id, 'TUS', 'TUS 1 YIL', 'Aktif', 'Klinik bilimler tekrar programı.'),
    (v_st3, 'Burak Öztürk', v_coach1_id, 'DUS', 'DUS 3 AY', 'Aktif', 'Son ay yoğun kamp.'),
    (v_st4, 'Elif Şahin', v_coach2_id, 'Komite', 'KOMİTE 3 AY', 'Aktif', 'Dönem 2 komite hazırlığı.'),
    (v_st5, 'Mert Çelik', v_coach2_id, 'YKS', 'YKS 1 YIL', 'Aktif', 'AYT matematik odaklı plan.'),
    (v_st6, 'Deniz Aydın', v_coach2_id, 'Komite', 'KOMİTE 6 AY', 'Tamamlandı', 'Koç aktarımı sonrası yeni planla tamamlandı.')
  ON CONFLICT (id) DO NOTHING;

  -- 5. Örnek Öğrenci Aktarımı (Deniz Aydın: Koç 1 -> Koç 2)
  INSERT INTO public.student_transfers (student_id, from_coach_id, to_coach_id, transferred_by, note)
  SELECT v_st6, v_coach1_id, v_coach2_id, v_admin_id, 'Komite uzmanlığı nedeniyle koç değişikliği yapıldı.'
  WHERE NOT EXISTS (
    SELECT 1 FROM public.student_transfers WHERE student_id = v_st6
  );

  -- 6. Örnek Zoom Görüşmeleri (Dönem: 2026-11-15_2026-12-15)
  -- Not: Ahmet Kaya'da 5 görüşme var (4 Zoom sınırını test etmek için)
  -- Not: Burak Öztürk'te 1 adet önceki dönem devri (is_carryover = true) var
  INSERT INTO public.zoom_sessions (
    coach_id, student_id, student_name_snapshot, session_date, billing_period,
    is_carryover, category_snapshot, unit_price_snapshot, notes
  )
  VALUES
    -- Dr. Zeynep Yılmaz - Ahmet Kaya (DUS, 5 görüşme -> Sınırlı: 4, Ham: 5)
    (v_coach1_id, v_st1, 'Ahmet Kaya', '2026-11-16', '2026-11-15_2026-12-15', false, 'DUS', 1000.00, 'Haftalık program ve kaynak planlaması'),
    (v_coach1_id, v_st1, 'Ahmet Kaya', '2026-11-23', '2026-11-15_2026-12-15', false, 'DUS', 1000.00, 'Deneme 1 analizi'),
    (v_coach1_id, v_st1, 'Ahmet Kaya', '2026-11-30', '2026-11-15_2026-12-15', false, 'DUS', 1000.00, 'Protetik diş tedavisi tekrar'),
    (v_coach1_id, v_st1, 'Ahmet Kaya', '2026-12-07', '2026-11-15_2026-12-15', false, 'DUS', 1000.00, 'Deneme 2 analizi'),
    (v_coach1_id, v_st1, 'Ahmet Kaya', '2026-12-13', '2026-11-15_2026-12-15', false, 'DUS', 1000.00, 'Ek motivasyon ve sınav stratejisi (5. görüşme)'),

    -- Dr. Zeynep Yılmaz - Selin Arslan (TUS, 3 görüşme)
    (v_coach1_id, v_st2, 'Selin Arslan', '2026-11-18', '2026-11-15_2026-12-15', false, 'TUS', 1000.00, 'Dahiliye konu dağılımı'),
    (v_coach1_id, v_st2, 'Selin Arslan', '2026-11-27', '2026-11-15_2026-12-15', false, 'TUS', 1000.00, 'Pediatri soru çözüm takibi'),
    (v_coach1_id, v_st2, 'Selin Arslan', '2026-12-09', '2026-11-15_2026-12-15', false, 'TUS', 1000.00, 'Aylık değerlendirme'),

    -- Dr. Zeynep Yılmaz - Burak Öztürk (Önceki dönemden devir alacak - bu dönem öğrenci sayısına dahil edilmez!)
    (v_coach1_id, v_st3, 'Burak Öztürk', '2026-11-10', '2026-11-15_2026-12-15', true, 'DUS', 1000.00, 'Önceki dönemden unutulan görüşme alacağı'),

    -- Emre Demir - Elif Şahin (Komite, 4 görüşme)
    (v_coach2_id, v_st4, 'Elif Şahin', '2026-11-17', '2026-11-15_2026-12-15', false, 'Komite', 300.00, 'Anatomi çalışma planı'),
    (v_coach2_id, v_st4, 'Elif Şahin', '2026-11-24', '2026-11-15_2026-12-15', false, 'Komite', 300.00, 'Fizyoloji özet kontrolü'),
    (v_coach2_id, v_st4, 'Elif Şahin', '2026-12-02', '2026-11-15_2026-12-15', false, 'Komite', 300.00, 'Çıkmış soru değerlendirmesi'),
    (v_coach2_id, v_st4, 'Elif Şahin', '2026-12-11', '2026-11-15_2026-12-15', false, 'Komite', 300.00, 'Komite öncesi son tekrar'),

    -- Emre Demir - Mert Çelik (YKS, 3 görüşme + 1 devir)
    (v_coach2_id, v_st5, 'Mert Çelik', '2026-11-19', '2026-11-15_2026-12-15', false, 'YKS', 300.00, 'TYT deneme analizi'),
    (v_coach2_id, v_st5, 'Mert Çelik', '2026-11-28', '2026-11-15_2026-12-15', false, 'YKS', 300.00, 'AYT türev planlaması'),
    (v_coach2_id, v_st5, 'Mert Çelik', '2026-12-10', '2026-11-15_2026-12-15', false, 'YKS', 300.00, 'Haftalık hedef revizyonu'),
    (v_coach2_id, v_st5, 'Mert Çelik', '2026-11-12', '2026-11-15_2026-12-15', true, 'YKS', 300.00, 'Kasım ilk dönem geç girilen kayıt'),

    -- Aktarılan öğrenci (Deniz Aydın) eski koçu Dr. Zeynep Yılmaz ile yaptığı geçmiş görüşme
    (v_coach1_id, v_st6, 'Deniz Aydın', '2026-10-22', '2026-10-15_2026-11-15', false, 'Komite', 300.00, 'Aktarım öncesi yapılan görüşme (eski koçta kalır)')
  ON CONFLICT (coach_id, student_id, session_date) DO NOTHING;

  -- Geçmiş bir dönemi kilitli örnek olarak ekle
  INSERT INTO public.payroll_locks (billing_period, is_locked, locked_by)
  VALUES ('2026-10-15_2026-11-15', true, v_admin_id)
  ON CONFLICT (billing_period) DO NOTHING;
END $$;
