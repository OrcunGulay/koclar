import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { buildPayrollWorkbook } from "@/lib/excel-export";
import { calculatePayroll, computeStudentProgressMap } from "@/lib/payroll";
import type { PricingRule, Profile, Student, ZoomSession } from "@/types/database";

const PRICING_RULES: PricingRule[] = [
  { category: "DUS", unit_price: 1000, monthly_zoom_cap: 4 },
  { category: "TUS", unit_price: 1000, monthly_zoom_cap: 4 },
  { category: "Komite", unit_price: 300, monthly_zoom_cap: 4 },
  { category: "YKS", unit_price: 300, monthly_zoom_cap: 4 },
];

const COACHES: Profile[] = [
  {
    id: "coach-1",
    full_name: "Dr. Zeynep Yılmaz",
    email: "zeynep@test.com",
    role: "coach",
    specialty: "DUS",
    is_active: true,
    created_at: "2026-01-01T00:00:00Z",
  },
  {
    id: "coach-2",
    full_name: "Emre Demir",
    email: "emre@test.com",
    role: "coach",
    specialty: "Komite & YKS",
    is_active: true,
    created_at: "2026-01-01T00:00:00Z",
  },
];

const STUDENTS: Student[] = [
  {
    id: "st-1",
    full_name: "Ahmet Kaya",
    assigned_coach_id: "coach-1",
    category: "DUS",
    package_name: "DUS 6 AY",
    status: "Aktif",
    notes: "",
    created_at: "2026-01-01T00:00:00Z",
  },
  {
    id: "st-2",
    full_name: "Burak Öztürk",
    assigned_coach_id: "coach-1",
    category: "DUS",
    package_name: "DUS 3 AY",
    status: "Aktif",
    notes: "",
    created_at: "2026-01-01T00:00:00Z",
  },
  {
    id: "st-3",
    full_name: "Elif Şahin",
    assigned_coach_id: "coach-2",
    category: "Komite",
    package_name: "KOMİTE 3 AY",
    status: "Aktif",
    notes: "",
    created_at: "2026-01-01T00:00:00Z",
  },
];

const PERIOD = "2026-11-15_2026-12-15";

const SESSIONS: ZoomSession[] = [
  // Ahmet Kaya - 5 normal DUS görüşmesi (4 sınırına takılır -> 4000 TL sınırlı, 5000 TL sınırsız)
  ...[16, 20, 25, 29, 30].map((day, idx) => ({
    id: `s-st1-${idx}`,
    coach_id: "coach-1",
    student_id: "st-1",
    student_name_snapshot: "Ahmet Kaya",
    session_date: `2026-11-${day}`,
    billing_period: PERIOD,
    is_carryover: false,
    category_snapshot: "DUS" as const,
    unit_price_snapshot: 1000,
    notes: `Görüşme ${idx + 1}`,
    created_at: `2026-11-${day}T10:00:00Z`,
  })),
  // Burak Öztürk - sadece 1 adet önceki dönem devri (öğrenci sayısına DAHİL EDİLMEMELİ, tutara DAHİL EDİLMELİ!)
  {
    id: "s-st2-carry",
    coach_id: "coach-1",
    student_id: "st-2",
    student_name_snapshot: "Burak Öztürk",
    session_date: "2026-11-10",
    billing_period: PERIOD,
    is_carryover: true,
    category_snapshot: "DUS",
    unit_price_snapshot: 1000,
    notes: "Devir alacak",
    created_at: "2026-11-20T10:00:00Z",
  },
  // Elif Şahin - 3 normal Komite görüşmesi (900 TL)
  ...[17, 24, 28].map((day, idx) => ({
    id: `s-st3-${idx}`,
    coach_id: "coach-2",
    student_id: "st-3",
    student_name_snapshot: "Elif Şahin",
    session_date: `2026-11-${day}`,
    billing_period: PERIOD,
    is_carryover: false,
    category_snapshot: "Komite" as const,
    unit_price_snapshot: 300,
    notes: `Komite ${idx + 1}`,
    created_at: `2026-11-${day}T10:00:00Z`,
  })),
];

describe("Hakediş Hesaplama Motoru", () => {
  it("4 Zoom sınırını uygular ve önceki ay devrini öğrenci sayısına dahil etmeden tutara ekler", () => {
    const result = calculatePayroll({
      billingPeriod: PERIOD,
      sessions: SESSIONS,
      coaches: COACHES,
      students: STUDENTS,
      pricingRules: PRICING_RULES,
      applyZoomCap: true,
    });

    // Global öğrenci sayısı: sadece is_carryover = false (Ahmet Kaya + Elif Şahin = 2; Burak Öztürk hariç!)
    expect(result.currentPeriodStudentCount).toBe(2);
    expect(result.totalRawZooms).toBe(9); // 5 + 1 + 3
    expect(result.totalCappedZooms).toBe(8); // 4 + 1 + 3
    expect(result.totalCarryoverZooms).toBe(1);
    expect(result.totalCappedAmount).toBe(5900); // 4000 + 1000 + 900
    expect(result.totalUncappedAmount).toBe(6900); // 5000 + 1000 + 900
    expect(result.activeTotalAmount).toBe(5900);

    const coach1 = result.coachSummaries.find((c) => c.coachId === "coach-1")!;
    expect(coach1.currentPeriodStudentCount).toBe(1); // Yalnızca Ahmet Kaya!
    expect(coach1.carryoverRawZooms).toBe(1);
    expect(coach1.totalRawZooms).toBe(6);
    expect(coach1.totalCappedZooms).toBe(5);
    expect(coach1.cappedAmount).toBe(5000);
    expect(coach1.uncappedAmount).toBe(6000);
    expect(coach1.overCapZooms).toBe(1);
  });

  it("Sınırsız görünüm modunda ham Zoom ve sınırsız tutarı aktif olarak döndürür", () => {
    const result = calculatePayroll({
      billingPeriod: PERIOD,
      sessions: SESSIONS,
      coaches: COACHES,
      students: STUDENTS,
      pricingRules: PRICING_RULES,
      applyZoomCap: false,
    });

    expect(result.activeTotalZooms).toBe(9);
    expect(result.activeTotalAmount).toBe(6900);
  });

  it("devir kaydı aynı öğrencideki mevcut dönem 4 sınırını tüketmez", () => {
    const withSameStudentCarryover: ZoomSession[] = [
      ...SESSIONS.slice(0, 4), // Ahmet Kaya 4 normal görüşme
      {
        id: "s-st1-carry",
        coach_id: "coach-1",
        student_id: "st-1",
        student_name_snapshot: "Ahmet Kaya",
        session_date: "2026-11-08",
        billing_period: PERIOD,
        is_carryover: true,
        category_snapshot: "DUS",
        unit_price_snapshot: 1000,
        notes: "Geçen aydan kalan",
        created_at: "2026-11-18T10:00:00Z",
      },
    ];

    const result = calculatePayroll({
      billingPeriod: PERIOD,
      sessions: withSameStudentCarryover,
      coaches: COACHES,
      students: STUDENTS,
      pricingRules: PRICING_RULES,
      applyZoomCap: true,
    });

    const coach1 = result.coachSummaries.find((c) => c.coachId === "coach-1")!;
    expect(coach1.currentPeriodStudentCount).toBe(1);
    expect(coach1.totalCappedZooms).toBe(5); // 4 mevcut dönem + 1 önceki dönem devir
    expect(coach1.cappedAmount).toBe(5000);
  });

  it("öğrenci ilerleme haritasını doğru üretir", () => {
    const map = computeStudentProgressMap(STUDENTS, SESSIONS, PERIOD, PRICING_RULES);
    expect(map.get("st-1")?.currentPeriodZooms).toBe(5);
    expect(map.get("st-1")?.cappedZooms).toBe(4);
    expect(map.get("st-1")?.overCapZooms).toBe(1);
    expect(map.get("st-2")?.currentPeriodZooms).toBe(0);
    expect(map.get("st-2")?.carryoverZooms).toBe(1);
    expect(map.get("st-3")?.currentPeriodZooms).toBe(3);
  });

  it("3 sayfalı gerçek Excel çalışma kitabını doğru sayfalarla üretir", () => {
    const result = calculatePayroll({
      billingPeriod: PERIOD,
      sessions: SESSIONS,
      coaches: COACHES,
      students: STUDENTS,
      pricingRules: PRICING_RULES,
      applyZoomCap: true,
    });

    const wb = buildPayrollWorkbook(result);
    expect(wb.SheetNames).toEqual([
      "Ödeme Özeti",
      "Toplantı Detayları",
      "Koç Durumları",
    ]);

    const buffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
    expect(buffer.byteLength).toBeGreaterThan(1000);

    const parsed = XLSX.read(buffer, { type: "buffer" });
    expect(parsed.SheetNames).toEqual([
      "Ödeme Özeti",
      "Toplantı Detayları",
      "Koç Durumları",
    ]);

    const detailsSheet = XLSX.utils.sheet_to_json(parsed.Sheets["Toplantı Detayları"]);
    expect(detailsSheet).toHaveLength(SESSIONS.length);
  });

  it("koç aktarılan öğrencinin geçmiş görüşmeleri eski koçta, yeni görüşmeleri yeni koçta hesaplanır", () => {
    const transferSessions: ZoomSession[] = [
      {
        id: "tr-old-1",
        coach_id: "coach-1",
        student_id: "st-3",
        student_name_snapshot: "Elif Şahin",
        session_date: "2026-11-18",
        billing_period: PERIOD,
        is_carryover: false,
        category_snapshot: "Komite",
        unit_price_snapshot: 300,
        notes: "Aktarım öncesi",
        created_at: "2026-11-18T10:00:00Z",
      },
      {
        id: "tr-new-1",
        coach_id: "coach-2",
        student_id: "st-3",
        student_name_snapshot: "Elif Şahin",
        session_date: "2026-11-26",
        billing_period: PERIOD,
        is_carryover: false,
        category_snapshot: "Komite",
        unit_price_snapshot: 300,
        notes: "Aktarım sonrası",
        created_at: "2026-11-26T10:00:00Z",
      },
    ];

    const result = calculatePayroll({
      billingPeriod: PERIOD,
      sessions: transferSessions,
      coaches: COACHES,
      students: STUDENTS,
      pricingRules: PRICING_RULES,
      applyZoomCap: true,
    });

    const coach1 = result.coachSummaries.find((c) => c.coachId === "coach-1")!;
    const coach2 = result.coachSummaries.find((c) => c.coachId === "coach-2")!;
    expect(coach1.cappedAmount).toBe(300);
    expect(coach2.cappedAmount).toBe(300);
    // Global benzersiz öğrenci sayısı aynı öğrenciyi çift saymaz
    expect(result.currentPeriodStudentCount).toBe(1);
  });

  it("özel aylık Zoom sınırını (örn. 5) dinamik olarak uygular", () => {
    const customRules: PricingRule[] = PRICING_RULES.map((r) =>
      r.category === "DUS" ? { ...r, monthly_zoom_cap: 5 } : r
    );

    const result = calculatePayroll({
      billingPeriod: PERIOD,
      sessions: SESSIONS,
      coaches: COACHES,
      students: STUDENTS,
      pricingRules: customRules,
      applyZoomCap: true,
    });

    const coach1 = result.coachSummaries.find((c) => c.coachId === "coach-1")!;
    expect(coach1.totalCappedZooms).toBe(6); // 5 normal DUS + 1 devir
    expect(coach1.cappedAmount).toBe(6000);
    expect(coach1.overCapZooms).toBe(0);
  });

  it("Admin tarafından sonradan eklenen özel kategoriyi (örn. LGS) ve görüşme saatini destekler", () => {
    const dynamicRules: PricingRule[] = [
      ...PRICING_RULES,
      { category: "LGS", unit_price: 450, monthly_zoom_cap: 4 },
    ];

    const lgsSessions: ZoomSession[] = [
      {
        id: "lgs-1",
        coach_id: "coach-2",
        student_id: "st-lgs",
        student_name_snapshot: "Kaan Demir",
        session_date: "2026-11-20",
        session_time: "19:30",
        billing_period: PERIOD,
        is_carryover: false,
        category_snapshot: "LGS",
        unit_price_snapshot: 450,
        notes: "Matematik deneme analizi",
        created_at: "2026-11-20T16:30:00Z",
      },
    ];

    const result = calculatePayroll({
      billingPeriod: PERIOD,
      sessions: lgsSessions,
      coaches: COACHES,
      students: STUDENTS,
      pricingRules: dynamicRules,
      applyZoomCap: true,
      categoryFilter: "LGS",
    });

    expect(result.activeTotalAmount).toBe(450);
    expect(result.annotatedSessions[0].session_time).toBe("19:30");

    const wb = buildPayrollWorkbook(result);
    const details = XLSX.utils.sheet_to_json<Record<string, unknown>>(
      wb.Sheets["Toplantı Detayları"]
    );
    expect(details[0]["Saat"]).toBe("19:30");
    expect(details[0]["Kategori"]).toBe("LGS");
  });
});
