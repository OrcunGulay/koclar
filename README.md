# Koçluk, Öğrenci Yönetimi ve Aylık Hakediş Platformu

Google Drive klasörleri ve manuel Excel işleyiş tablolarının yerini alan, Türkçe arayüzlü, mobil uyumlu ve **rol bazlı veri izolasyonuna (Supabase Auth + PostgreSQL RLS)** sahip tam kapsamlı koçluk & hakediş yönetim uygulaması.

## Özellikler

- **Rol Bazlı Yetkilendirme & Katı İzolasyon:**
  - İki rol: **Admin (Yönetici)** ve **Koç (Coach)**.
  - Dışarıdan kayıt kapalıdır; yeni koç hesapları yalnızca Admin tarafından şifre belirlenerek veya e-posta davet bağlantısı gönderilerek oluşturulur.
  - PostgreSQL **Row Level Security (RLS)** ve sunucu API kontrolleri ile her koç yalnızca kendisine atanmış öğrencileri, kendi girdiği Zoom görüşmelerini ve kendi hakediş özetini görebilir.
- **15'ten 15'e Ödeme Dönemi Mantığı:**
  - Görüşme tarihleri otomatik olarak her ayın 15'inden sonraki ayın 15'ine (örn. `15 Kasım 2026 – 15 Aralık 2026`) gruplanır.
  - Admin herhangi bir ödeme dönemini kilitleyebilir; kilitli dönemlerde koçlar geriye dönük ekleme, düzenleme veya silme yapamaz.
- **4 Zoom Sınırı & Şeffaf Karşılaştırma:**
  - Ödemeye esas görüşme sayısı standart olarak `MIN(ham_zoom_sayisi, aylık_sınır)` (varsayılan 4) şeklinde hesaplanır.
  - Admin panelindeki tek anahtarla **4 Zoom Sınırı Aktif / Sınırsız Görünüm** arasında anında karşılaştırma yapılabilir.
- **Önceki Ay (Devir/Ek) Alacak Kayıtları:**
  - `is_carryover = true` olarak işaretlenen geçmiş dönem kayıtları toplam Zoom ve toplam hakedişe eklenir, ancak **"Bu Dönem Aktif Öğrenci Sayısı"** metriğine dahil edilmez.
- **Koç Değişikliği (Öğrenci Aktarımı):**
  - Atomik `transfer_student` RPC fonksiyonu ile öğrenci yeni koça aktarılır ve `student_transfers` tablosuna denetim kaydı düşülür; eski koçun geçmiş görüşmeleri eski koçun hakedişinde korunur.
- **Mükerrer Kayıt Koruması:**
  - Aynı koç, aynı öğrenci ve aynı tarih için çift görüşme girişi hem arayüzde canlı uyarıyla hem API'de (`409 Conflict`) hem veritabanı `UNIQUE` kısıtıyla engellenir.
- **3 Sayfalı Gerçek `.xlsx` Excel Raporu:**
  - Tek tıkla `Ödeme Özeti`, `Toplantı Detayları` ve `Koç Durumları` sayfalarını içeren gerçek Excel dosyası indirilir.

## Kurulum

### 1. Bağımlılıkları Yükleyin

```bash
npm install
```

### 2. Ortam Değişkenlerini Hazırlayın

`.env.example` dosyasını `.env.local` olarak kopyalayın ve Supabase proje bilgilerinizi girin:

```bash
cp .env.example .env.local
```

```env
NEXT_PUBLIC_SUPABASE_URL=https://PROJE-REF.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...
SUPABASE_SERVICE_ROLE_KEY=eyJ...
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

### 3. Veritabanı Şemasını ve RLS Politikalarını Uygulayın

Supabase Dashboard > **SQL Editor** ekranından `supabase/migrations/001_initial_schema.sql` dosyasının tamamını çalıştırın.

### 4. Başlangıç Örnek Verilerini (1 Admin + 2 Koç) Yükleyin

**Önerilen yöntem (Supabase Admin API ile):**

```bash
npm run seed
```

**Alternatif (SQL Editor üzerinden):** `supabase/seed.sql` dosyasını çalıştırın.

**Örnek Giriş Bilgileri:**
- **Admin:** `admin@koclukplatformu.com` / `Admin123!`
- **Koç 1:** `zeynep.yilmaz@koclukplatformu.com` / `Koc12345!`
- **Koç 2:** `emre.demir@koclukplatformu.com` / `Koc12345!`

> **Supabase Auth Ayarı:** Supabase Dashboard > Authentication > Providers > Email bölümünde **Enable Sign Ups** seçeneğini kapatarak dışarıdan kayıtları Auth seviyesinde de kapatmanız önerilir (Admin API ile oluşturulan/davet edilen kullanıcılar etkilenmez).

### 5. Uygulamayı Çalıştırın

```bash
npm run dev
```

## Doğrulama Komutları

```bash
npm run typecheck
npm run lint
npm test
npm run build
```
