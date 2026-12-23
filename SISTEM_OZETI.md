# Koçluk, Öğrenci Yönetimi ve Aylık Hakediş Platformu — Sistem Özeti

Bu doküman; Google Drive ve manuel Excel tablolarının yerini almak üzere geliştirilmiş, **rol bazlı veri izolasyonuna** sahip **Koçluk, Öğrenci Yönetimi ve Aylık Hakediş Platformu**nun tüm mimarisini, veritabanı şemasını, iş kurallarını, sayfalarını ve API uç noktalarını özetler.

---

## 1. Teknoloji Yığını

Kaynak: [`package.json`](./package.json)

- **Çatı:** Next.js 15 (App Router) + React 19 + TypeScript 5.8
- **Stil & Arayüz:** Tailwind CSS 4, `lucide-react` (ikonlar), `recharts` (grafikler), `sonner` (bildirimler)
- **Veritabanı & Kimlik Doğrulama:** Supabase (`@supabase/ssr`, `@supabase/supabase-js`) — PostgreSQL + Auth + Row Level Security (RLS)
- **Doğrulama:** `zod`
- **Raporlama:** `xlsx` (gerçek 3 sayfalı `.xlsx` Excel çıktısı)
- **Test:** Vitest (`npm test`)

---

## 2. Mimari ve Güvenlik Katmanları

Sistem üç katmanlı güvenlik uygular:

1. **Middleware & Sayfa Koruması** ([`src/middleware.ts`](./src/middleware.ts), [`src/lib/auth.ts`](./src/lib/auth.ts)):
   - Giriş yapmamış kullanıcılar `/login` sayfasına yönlendirilir.
   - `profiles.is_active = false` olan (pasife alınmış) hesaplar engellenir (`?hata=pasif`).
   - `/admin/*` rotaları yalnızca `admin`, `/koc/*` rotaları yalnızca `coach` rolüne açıktır; yanlış panele giren kullanıcı otomatik olarak kendi paneline yönlendirilir.
2. **Sunucu API Kontrolleri (`src/app/api/**`):**
   - Her API route'u `requireApiAuth()` ile oturum ve rol doğrular.
   - Koç isteklerinde RLS'e ek olarak sorgu düzeyinde de `coach_id = auth.profile.id` filtresi uygulanır.
3. **Veritabanı RLS & Tetikleyiciler** ([`001_initial_schema.sql`](./supabase/migrations/001_initial_schema.sql)):
   - Tüm tablolarda RLS aktiftir; `anon` rolünün tüm tablo yetkileri kaldırılmıştır ([`002_grant_permissions.sql`](./supabase/migrations/002_grant_permissions.sql)).
   - `SECURITY DEFINER` yardımcı fonksiyonlar (`is_admin()`, `is_active_coach()`, `is_period_locked()`, `compute_billing_period()`) özyineleme olmadan yetki ve dönem kontrolü yapar.
   - `trg_zoom_sessions_before_write` tetikleyicisi; koçların başkasının öğrencisine kayıt girmesini, `is_carryover` / `unit_price_snapshot` / `category_snapshot` / `coach_id` alanlarını manipüle etmesini ve kilitli dönemlere yazmasını veritabanı seviyesinde engeller.

---

## 3. Veritabanı Şeması (6 Tablo)

Tanımlar [`001_initial_schema.sql`](./supabase/migrations/001_initial_schema.sql) ve [`003_dynamic_categories_phone_time.sql`](./supabase/migrations/003_dynamic_categories_phone_time.sql) içinde yer alır:

| Tablo | Görevi | Önemli Detaylar |
| --- | --- | --- |
| `profiles` | Kullanıcılar (`admin` / `coach`) | `auth.users` ile 1-1 ilişkili; `specialty`, `is_active` alanlarını tutar |
| `pricing_rules` | Kategori bazlı ücret & sınır kuralları | Varsayılan: `DUS` (1000 TL), `TUS` (1000 TL), `Komite` (300 TL), `YKS` (300 TL), aylık sınır `4`. Admin dinamik olarak yeni kategori ekleyebilir |
| `students` | Öğrenci kayıtları | `assigned_coach_id`, `category` (`pricing_rules` FK), `phone`, `package_name`, `status` (`Aktif` / `Tamamlandı` / `Pasif`), `notes` |
| `student_transfers` | Koç değişikliği denetim kayıtları | Kim (`transferred_by`), kimden (`from_coach_id`), kime (`to_coach_id`), ne zaman, not |
| `payroll_locks` | Ödeme dönemi kilitleri | `billing_period` bazında `is_locked` durumu |
| `zoom_sessions` | Zoom görüşme & hakediş kayıtları | `session_date`, `session_time` (`HH:MM`), `billing_period`, `is_carryover`, `student_name_snapshot`, `category_snapshot`, `unit_price_snapshot`. **Mükerrer koruması:** `UNIQUE (coach_id, student_id, session_date)` |

---

## 4. Temel İş Kuralları

- **15'ten 15'e Ödeme Dönemi** ([`src/lib/billing-period.ts`](./src/lib/billing-period.ts)):
  - Ayın 15'i ve sonrası o ayın dönemine, 14'ü ve öncesi bir önceki ayın dönemine atanır (ör. `2026-11-15` – `2026-12-14` → `2026-11-15_2026-12-15` → *"15 Kasım 2026 – 15 Aralık 2026"*). Yıl geçişlerini (Aralık → Ocak) doğru işler.
- **Hakediş ve Aylık Zoom Sınırı** ([`src/lib/payroll.ts`](./src/lib/payroll.ts)):
  - Görüşmeler `(coach_id, student_id, is_carryover)` bazında gruplanıp kronolojik sıralanır.
  - Her grupta ödemeye esas görüşme sayısı `MIN(ham, aylık_sınır)` (varsayılan 4) olarak hesaplanır.
  - Admin tek anahtarla **4 Zoom Sınırı Aktif / Sınırsız Görünüm** arasında anlık karşılaştırma yapabilir.
- **Önceki Ay (Devir/Ek) Kayıtları (`is_carryover = true`):**
  - Yalnızca Admin tarafından girilebilir.
  - Mevcut dönemin 4 Zoom sınırını tüketmez; kendi grubunda sınırlanır ve toplam Zoom / hakediş tutarına eklenir.
  - **"Bu Dönem Aktif Öğrenci Sayısı"** metriğine dahil **edilmez**.
- **Atomik Koç Değişikliği (`transfer_student` RPC):**
  - [`transfer/route.ts`](./src/app/api/admin/students/[id]/transfer/route.ts) üzerinden `transfer_student` PostgreSQL fonksiyonu çalışır.
  - Öğrencinin `assigned_coach_id` değeri güncellenir ve `student_transfers` tablosuna kayıt düşülür.
  - Geçmiş `zoom_sessions` kayıtlarına **dokunulmaz**; eski koçun görüşmeleri kendi hakedişinde korunur (`student_name_snapshot` sayesinde isimler kaybolmaz).
- **Snapshot Bütünlüğü:**
  - Görüşme eklendiği andaki öğrenci adı, kategori ve birim ücret (`unit_price_snapshot`) sabitlenir; ileride ücret kuralı değişse bile geçmiş hakedişler bozulmaz.
- **Dönem Kilidi:**
  - Admin bir dönemi kilitlediğinde koçlar o döneme yeni kayıt ekleyemez, mevcut kayıtları düzenleyemez/silemez veya tarihini kilitli bir döneme taşıyamaz.
- **Mükerrer Kayıt Koruması:**
  - Aynı koç, aynı öğrenci ve aynı tarih için çift kayıt hem API'de (`409 Conflict` / `DUPLICATE_SESSION`) hem veritabanı `UNIQUE` kısıtıyla engellenir.

---

## 5. Sayfalar ve Kullanıcı Panelleri

Navigasyon yapısı [`src/components/ui/app-shell.tsx`](./src/components/ui/app-shell.tsx) içinde tanımlıdır.

### Ortak
- `/login` — Giriş ekranı (dışarıdan kayıt kapalıdır)
- `/sifre-belirle` — Davet linkiyle gelen koçların ilk şifre belirleme sayfası

### Yönetici (Admin) Paneli (`/admin`)
- `/admin` — **Genel Bakış & Hakediş:** Dönem seçimi, kategori filtresi, 4 Zoom sınırı aç/kapa, dönem kilitleme, KPI'lar, grafikler ve `.xlsx` Excel dışa aktarım
- `/admin/ogrenciler` — **Öğrenciler & Kayıt:** Öğrenci CRUD (telefon dahil), koç aktarımı ve aktarım geçmişi
- `/admin/gorusmeler` — **Tüm Görüşmeler:** Tüm koçların kayıtlarını görme, devir (`is_carryover`) ekleme, fiyat/dönem düzenleme ve silme
- `/admin/ayarlar` — **Koç Yönetimi & Ayarlar:** Şifreyle veya e-posta davet linkiyle koç oluşturma, koç aktif/pasif yapma, dinamik kategori & ücret/Zoom sınırı yönetimi

### Koç Paneli (`/koc`)
- `/koc` — **Özetim:** Yalnızca kendi görüşmeleri ve hakediş özeti
- `/koc/ogrencilerim` — **Öğrencilerim:** Yalnızca kendisine atanmış öğrenciler ve dönem içi Zoom ilerlemeleri (`3 / 4` gibi)
- `/koc/gorusmeler` — **Görüşme Ekle & Geçmişim:** Görüşme ekleme (tarih + isteğe bağlı saat + not), kilitli olmayan dönemlerde düzenleme/silme

---

## 6. API Uç Noktaları (`src/app/api/**`)

| Endpoint | Metotlar | Yetki | İşlev |
| --- | --- | --- | --- |
| `/api/auth/callback` | `GET` | Herkes | Supabase davet/auth kodunu oturuma çevirir |
| `/api/auth/logout` | `POST` | Oturum | Çıkış yapar |
| `/api/sessions` | `GET`, `POST` | Admin, Koç | Görüşme listeleme (koça izole) ve ekleme (mükerrer + kilit + snapshot kontrolü) |
| `/api/sessions/[id]` | `PATCH`, `DELETE` | Admin, Koç | Görüşme güncelleme/silme |
| `/api/admin/coaches` | `GET`, `POST` | Admin | Koç listeleme; şifre veya e-posta davetiyle koç oluşturma (`SUPABASE_SERVICE_ROLE_KEY` gerektirir) |
| `/api/admin/coaches/[id]` | `PATCH` | Admin | Koç bilgi/aktiflik güncelleme |
| `/api/admin/students` | `GET`, `POST` | Admin | Öğrenci listeleme ve ekleme |
| `/api/admin/students/[id]` | `PATCH`, `DELETE` | Admin | Öğrenci güncelleme ve silme (geçmiş görüşmesi varsa `409` ile engellenir) |
| `/api/admin/students/[id]/transfer` | `GET`, `POST` | Admin | Aktarım geçmişi ve atomik `transfer_student` RPC |
| `/api/admin/pricing-rules` | `GET` (Admin/Koç), `POST`/`PATCH`/`DELETE` (Admin) | Rol bazlı | Dinamik kategori, birim ücret ve aylık Zoom sınırı yönetimi |
| `/api/admin/payroll-locks` | `GET` (Admin/Koç), `POST` (Admin) | Rol bazlı | Dönem kilitlerini okuma ve açma/kapama |

---

## 7. Excel Dışa Aktarım ve Testler

- **Excel** ([`src/lib/excel-export.ts`](./src/lib/excel-export.ts)): Tek tıkla `hakedis_<dönem>_<sinirli|sinirsiz>.xlsx` dosyası üretir. 3 sayfadan oluşur:
  1. `Ödeme Özeti`
  2. `Toplantı Detayları`
  3. `Koç Durumları`
- **Birim Testleri:**
  - [`src/lib/__tests__/billing-period.test.ts`](./src/lib/__tests__/billing-period.test.ts): 15'ten 15'e dönem hesabı, yıl geçişleri, Türkçe para/tarih biçimlendirme.
  - [`src/lib/__tests__/payroll.test.ts`](./src/lib/__tests__/payroll.test.ts): 4 Zoom sınırı, sınırsız görünüm, devir (`is_carryover`) kayıtlarının sınır/öğrenci sayısına etkisi, koç aktarımı, dinamik kategori & saat desteği ve Excel üretimi.
