/**
 * Supabase Admin API kullanarak 1 Admin + 2 Koç ve örnek verileri oluşturur.
 * Kullanım: npm run seed
 * Gereksinim: .env.local içinde NEXT_PUBLIC_SUPABASE_URL ve SUPABASE_SERVICE_ROLE_KEY
 */
import { createClient } from "@supabase/supabase-js";
import * as fs from "fs";
import * as path from "path";

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, "utf-8");
  for (const line of content.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, "");
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

loadEnvLocal();

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
  console.error(
    "HATA: NEXT_PUBLIC_SUPABASE_URL ve SUPABASE_SERVICE_ROLE_KEY tanımlı olmalıdır (.env.local)."
  );
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

interface SeedUser {
  email: string;
  password: string;
  full_name: string;
  role: "admin" | "coach";
  specialty: "Komite" | "YKS" | "Komite & YKS" | "DUS" | "TUS" | null;
}

const SEED_USERS: SeedUser[] = [
  {
    email: "admin@koclukplatformu.com",
    password: "Admin123!",
    full_name: "Sistem Yöneticisi",
    role: "admin",
    specialty: null,
  },
  {
    email: "zeynep.yilmaz@koclukplatformu.com",
    password: "Koc12345!",
    full_name: "Dr. Zeynep Yılmaz",
    role: "coach",
    specialty: "DUS",
  },
  {
    email: "emre.demir@koclukplatformu.com",
    password: "Koc12345!",
    full_name: "Emre Demir",
    role: "coach",
    specialty: "Komite & YKS",
  },
];

async function ensureUser(u: SeedUser): Promise<string> {
  const { data: listData, error: listError } = await supabase.auth.admin.listUsers();
  if (listError) throw listError;

  const existing = listData.users.find(
    (item) => item.email?.toLowerCase() === u.email.toLowerCase()
  );

  let userId: string;
  if (existing) {
    userId = existing.id;
    console.log(`Mevcut kullanıcı bulundu: ${u.email} (${userId})`);
  } else {
    const { data, error } = await supabase.auth.admin.createUser({
      email: u.email,
      password: u.password,
      email_confirm: true,
      user_metadata: { full_name: u.full_name },
    });
    if (error) throw error;
    userId = data.user.id;
    console.log(`Yeni kullanıcı oluşturuldu: ${u.email} (${userId})`);
  }

  const { error: profileError } = await supabase.from("profiles").upsert(
    {
      id: userId,
      full_name: u.full_name,
      email: u.email,
      role: u.role,
      specialty: u.specialty,
      is_active: true,
    },
    { onConflict: "id" }
  );
  if (profileError) throw profileError;

  return userId;
}

async function main() {
  console.log("Koçluk Platformu örnek verileri yükleniyor...\n");

  const adminId = await ensureUser(SEED_USERS[0]);
  const coach1Id = await ensureUser(SEED_USERS[1]);
  const coach2Id = await ensureUser(SEED_USERS[2]);

  // Varsayılan ücretlendirme kuralları
  const { error: rulesErr } = await supabase.from("pricing_rules").upsert(
    [
      { category: "DUS", unit_price: 1000, monthly_zoom_cap: 4 },
      { category: "TUS", unit_price: 1000, monthly_zoom_cap: 4 },
      { category: "Komite", unit_price: 300, monthly_zoom_cap: 4 },
      { category: "YKS", unit_price: 300, monthly_zoom_cap: 4 },
    ],
    { onConflict: "category" }
  );
  if (rulesErr) throw rulesErr;

  // Öğrencileri kontrol et ve ekle
  const { data: existingStudents } = await supabase.from("students").select("id, full_name");
  const studentMap = new Map<string, string>(
    (existingStudents ?? []).map((s) => [s.full_name, s.id])
  );

  const sampleStudents = [
    {
      full_name: "Ahmet Kaya",
      assigned_coach_id: coach1Id,
      category: "DUS",
      package_name: "DUS 6 AY",
      status: "Aktif",
      notes: "Haftalık deneme analizi yapılıyor.",
    },
    {
      full_name: "Selin Arslan",
      assigned_coach_id: coach1Id,
      category: "TUS",
      package_name: "TUS 1 YIL",
      status: "Aktif",
      notes: "Klinik bilimler tekrar programı.",
    },
    {
      full_name: "Burak Öztürk",
      assigned_coach_id: coach1Id,
      category: "DUS",
      package_name: "DUS 3 AY",
      status: "Aktif",
      notes: "Son ay yoğun kamp.",
    },
    {
      full_name: "Elif Şahin",
      assigned_coach_id: coach2Id,
      category: "Komite",
      package_name: "KOMİTE 3 AY",
      status: "Aktif",
      notes: "Dönem 2 komite hazırlığı.",
    },
    {
      full_name: "Mert Çelik",
      assigned_coach_id: coach2Id,
      category: "YKS",
      package_name: "YKS 1 YIL",
      status: "Aktif",
      notes: "AYT matematik odaklı plan.",
    },
    {
      full_name: "Deniz Aydın",
      assigned_coach_id: coach2Id,
      category: "Komite",
      package_name: "KOMİTE 6 AY",
      status: "Tamamlandı",
      notes: "Koç aktarımı sonrası yeni planla tamamlandı.",
    },
  ];

  for (const st of sampleStudents) {
    if (!studentMap.has(st.full_name)) {
      const { data, error } = await supabase
        .from("students")
        .insert(st)
        .select("id")
        .single();
      if (error) throw error;
      studentMap.set(st.full_name, data.id);
    }
  }

  const st1 = studentMap.get("Ahmet Kaya")!;
  const st2 = studentMap.get("Selin Arslan")!;
  const st3 = studentMap.get("Burak Öztürk")!;
  const st4 = studentMap.get("Elif Şahin")!;
  const st5 = studentMap.get("Mert Çelik")!;
  const st6 = studentMap.get("Deniz Aydın")!;

  const sampleSessions = [
    {
      coach_id: coach1Id,
      student_id: st1,
      student_name_snapshot: "Ahmet Kaya",
      session_date: "2026-11-16",
      billing_period: "2026-11-15_2026-12-15",
      is_carryover: false,
      category_snapshot: "DUS",
      unit_price_snapshot: 1000,
      notes: "Haftalık program ve kaynak planlaması",
    },
    {
      coach_id: coach1Id,
      student_id: st1,
      student_name_snapshot: "Ahmet Kaya",
      session_date: "2026-11-23",
      billing_period: "2026-11-15_2026-12-15",
      is_carryover: false,
      category_snapshot: "DUS",
      unit_price_snapshot: 1000,
      notes: "Deneme 1 analizi",
    },
    {
      coach_id: coach1Id,
      student_id: st1,
      student_name_snapshot: "Ahmet Kaya",
      session_date: "2026-11-30",
      billing_period: "2026-11-15_2026-12-15",
      is_carryover: false,
      category_snapshot: "DUS",
      unit_price_snapshot: 1000,
      notes: "Protetik diş tedavisi tekrar",
    },
    {
      coach_id: coach1Id,
      student_id: st1,
      student_name_snapshot: "Ahmet Kaya",
      session_date: "2026-12-07",
      billing_period: "2026-11-15_2026-12-15",
      is_carryover: false,
      category_snapshot: "DUS",
      unit_price_snapshot: 1000,
      notes: "Deneme 2 analizi",
    },
    {
      coach_id: coach1Id,
      student_id: st1,
      student_name_snapshot: "Ahmet Kaya",
      session_date: "2026-12-13",
      billing_period: "2026-11-15_2026-12-15",
      is_carryover: false,
      category_snapshot: "DUS",
      unit_price_snapshot: 1000,
      notes: "Ek motivasyon ve sınav stratejisi (5. görüşme)",
    },
    {
      coach_id: coach1Id,
      student_id: st2,
      student_name_snapshot: "Selin Arslan",
      session_date: "2026-11-18",
      billing_period: "2026-11-15_2026-12-15",
      is_carryover: false,
      category_snapshot: "TUS",
      unit_price_snapshot: 1000,
      notes: "Dahiliye konu dağılımı",
    },
    {
      coach_id: coach1Id,
      student_id: st2,
      student_name_snapshot: "Selin Arslan",
      session_date: "2026-11-27",
      billing_period: "2026-11-15_2026-12-15",
      is_carryover: false,
      category_snapshot: "TUS",
      unit_price_snapshot: 1000,
      notes: "Pediatri soru çözüm takibi",
    },
    {
      coach_id: coach1Id,
      student_id: st2,
      student_name_snapshot: "Selin Arslan",
      session_date: "2026-12-09",
      billing_period: "2026-11-15_2026-12-15",
      is_carryover: false,
      category_snapshot: "TUS",
      unit_price_snapshot: 1000,
      notes: "Aylık değerlendirme",
    },
    {
      coach_id: coach1Id,
      student_id: st3,
      student_name_snapshot: "Burak Öztürk",
      session_date: "2026-11-10",
      billing_period: "2026-11-15_2026-12-15",
      is_carryover: true,
      category_snapshot: "DUS",
      unit_price_snapshot: 1000,
      notes: "Önceki dönemden unutulan görüşme alacağı",
    },
    {
      coach_id: coach2Id,
      student_id: st4,
      student_name_snapshot: "Elif Şahin",
      session_date: "2026-11-17",
      billing_period: "2026-11-15_2026-12-15",
      is_carryover: false,
      category_snapshot: "Komite",
      unit_price_snapshot: 300,
      notes: "Anatomi çalışma planı",
    },
    {
      coach_id: coach2Id,
      student_id: st4,
      student_name_snapshot: "Elif Şahin",
      session_date: "2026-11-24",
      billing_period: "2026-11-15_2026-12-15",
      is_carryover: false,
      category_snapshot: "Komite",
      unit_price_snapshot: 300,
      notes: "Fizyoloji özet kontrolü",
    },
    {
      coach_id: coach2Id,
      student_id: st4,
      student_name_snapshot: "Elif Şahin",
      session_date: "2026-12-02",
      billing_period: "2026-11-15_2026-12-15",
      is_carryover: false,
      category_snapshot: "Komite",
      unit_price_snapshot: 300,
      notes: "Çıkmış soru değerlendirmesi",
    },
    {
      coach_id: coach2Id,
      student_id: st4,
      student_name_snapshot: "Elif Şahin",
      session_date: "2026-12-11",
      billing_period: "2026-11-15_2026-12-15",
      is_carryover: false,
      category_snapshot: "Komite",
      unit_price_snapshot: 300,
      notes: "Komite öncesi son tekrar",
    },
    {
      coach_id: coach2Id,
      student_id: st5,
      student_name_snapshot: "Mert Çelik",
      session_date: "2026-11-19",
      billing_period: "2026-11-15_2026-12-15",
      is_carryover: false,
      category_snapshot: "YKS",
      unit_price_snapshot: 300,
      notes: "TYT deneme analizi",
    },
    {
      coach_id: coach2Id,
      student_id: st5,
      student_name_snapshot: "Mert Çelik",
      session_date: "2026-11-28",
      billing_period: "2026-11-15_2026-12-15",
      is_carryover: false,
      category_snapshot: "YKS",
      unit_price_snapshot: 300,
      notes: "AYT türev planlaması",
    },
    {
      coach_id: coach2Id,
      student_id: st5,
      student_name_snapshot: "Mert Çelik",
      session_date: "2026-12-10",
      billing_period: "2026-11-15_2026-12-15",
      is_carryover: false,
      category_snapshot: "YKS",
      unit_price_snapshot: 300,
      notes: "Haftalık hedef revizyonu",
    },
    {
      coach_id: coach2Id,
      student_id: st5,
      student_name_snapshot: "Mert Çelik",
      session_date: "2026-11-12",
      billing_period: "2026-11-15_2026-12-15",
      is_carryover: true,
      category_snapshot: "YKS",
      unit_price_snapshot: 300,
      notes: "Kasım ilk dönem geç girilen kayıt",
    },
    {
      coach_id: coach1Id,
      student_id: st6,
      student_name_snapshot: "Deniz Aydın",
      session_date: "2026-10-22",
      billing_period: "2026-10-15_2026-11-15",
      is_carryover: false,
      category_snapshot: "Komite",
      unit_price_snapshot: 300,
      notes: "Aktarım öncesi yapılan görüşme (eski koçta kalır)",
    },
  ];

  const { error: sessionsErr } = await supabase.from("zoom_sessions").upsert(sampleSessions, {
    onConflict: "coach_id,student_id,session_date",
    ignoreDuplicates: true,
  });
  if (sessionsErr) throw sessionsErr;

  await supabase
    .from("payroll_locks")
    .upsert(
      { billing_period: "2026-10-15_2026-11-15", is_locked: true, locked_by: adminId },
      { onConflict: "billing_period" }
    );

  console.log("\nSeed işlemi başarıyla tamamlandı!");
  console.log("Giriş Bilgileri:");
  console.log("  Admin : admin@koclukplatformu.com / Admin123!");
  console.log("  Koç 1 : zeynep.yilmaz@koclukplatformu.com / Koc12345!");
  console.log("  Koç 2 : emre.demir@koclukplatformu.com / Koc12345!");
}

main().catch((err) => {
  console.error("Seed hatası:", err);
  process.exit(1);
});
