import type { Category, PricingRule, Profile, Student, ZoomSession } from "@/types/database";

export interface AnnotatedZoomSession extends ZoomSession {
  effectiveCap: number;
  sessionIndexInGroup: number; // 1-based index within (coach, student, is_carryover)
  isWithinCap: boolean;
  cappedAmount: number;
  uncappedAmount: number;
  activeAmount: number;
  resolvedStudentName: string;
  resolvedCoachName: string;
}

export interface CoachPayrollSummary {
  coachId: string;
  coachName: string;
  coachEmail: string;
  specialty: string;
  isActive: boolean;
  assignedActiveStudentCount: number;
  /** Yalnızca mevcut dönem (is_carryover = false) görüşme yapılan benzersiz öğrenci sayısı */
  currentPeriodStudentCount: number;
  currentPeriodRawZooms: number;
  currentPeriodCappedZooms: number;
  carryoverRawZooms: number;
  carryoverCappedZooms: number;
  totalRawZooms: number;
  totalCappedZooms: number;
  activeZooms: number;
  overCapZooms: number;
  cappedAmount: number;
  uncappedAmount: number;
  activeAmount: number;
  overCapDifference: number;
}

export interface PayrollCalculationResult {
  billingPeriod: string;
  applyZoomCap: boolean;
  categoryFilter: Category | "ALL";
  activeCoachCount: number;
  /** Yalnızca mevcut dönem (is_carryover = false) görüşme yapılan benzersiz öğrenci sayısı */
  currentPeriodStudentCount: number;
  totalRawZooms: number;
  totalCappedZooms: number;
  totalCarryoverZooms: number;
  activeTotalZooms: number;
  totalCappedAmount: number;
  totalUncappedAmount: number;
  activeTotalAmount: number;
  overCapDifference: number;
  coachSummaries: CoachPayrollSummary[];
  annotatedSessions: AnnotatedZoomSession[];
}

export interface StudentPeriodProgress {
  studentId: string;
  currentPeriodZooms: number;
  carryoverZooms: number;
  cap: number;
  cappedZooms: number;
  overCapZooms: number;
}

const DEFAULT_MONTHLY_CAP = 4;

export function buildCapMap(pricingRules: PricingRule[]): Map<Category, number> {
  const map = new Map<Category, number>();
  for (const rule of pricingRules) {
    map.set(rule.category, Math.max(1, Number(rule.monthly_zoom_cap) || DEFAULT_MONTHLY_CAP));
  }
  return map;
}

/**
 * Seçilen dönem, kategori filtresi ve 4 Zoom sınır ayarına göre tam hakediş hesabını yapar.
 *
 * Temel İş Kuralları:
 * 1. Aynı (koç, öğrenci, devir_durumu) grubunda ödemeye esas görüşme sayısı MIN(ham, aylık_sınır) olur.
 *    Devir (is_carryover = true) kayıtları önceki döneme ait olduğu için mevcut dönemin 4 sınırını tüketmez,
 *    kendi grubunda sınırlanır ve toplam Zoom / toplam hakedişe eklenir.
 * 2. "Bu Dönem Öğrenci Sayısı" yalnızca is_carryover = false kayıtlarındaki benzersiz öğrenci sayısıdır.
 * 3. Aktarım sonrası geçmiş görüşmeler eski koçun coach_id'si üzerinde kaldığı için eski koça yazılır.
 */
export function calculatePayroll(params: {
  billingPeriod: string;
  sessions: ZoomSession[];
  coaches: Profile[];
  students?: Student[];
  pricingRules: PricingRule[];
  applyZoomCap: boolean;
  categoryFilter?: Category | "ALL";
  includeZeroActivityCoaches?: boolean;
}): PayrollCalculationResult {
  const {
    billingPeriod,
    sessions,
    coaches,
    students = [],
    pricingRules,
    applyZoomCap,
    categoryFilter = "ALL",
    includeZeroActivityCoaches = true,
  } = params;

  const capMap = buildCapMap(pricingRules);
  const coachMap = new Map<string, Profile>(coaches.map((c) => [c.id, c]));

  // Dönem ve kategoriye göre filtrele
  const filteredSessions = sessions.filter((s) => {
    if (s.billing_period !== billingPeriod) return false;
    if (categoryFilter !== "ALL" && s.category_snapshot !== categoryFilter) return false;
    return true;
  });

  // (coach_id, student_id, is_carryover) bazında grupla ve kronolojik sırala
  const grouped = new Map<string, ZoomSession[]>();
  for (const session of filteredSessions) {
    const key = `${session.coach_id}::${session.student_id}::${session.is_carryover ? "1" : "0"}`;
    const list = grouped.get(key) ?? [];
    list.push(session);
    grouped.set(key, list);
  }

  const annotatedSessions: AnnotatedZoomSession[] = [];

  for (const groupSessions of grouped.values()) {
    groupSessions.sort((a, b) => {
      const dateCmp = a.session_date.localeCompare(b.session_date);
      if (dateCmp !== 0) return dateCmp;
      const timeCmp = (a.session_time || "").localeCompare(b.session_time || "");
      if (timeCmp !== 0) return timeCmp;
      const createdCmp = a.created_at.localeCompare(b.created_at);
      if (createdCmp !== 0) return createdCmp;
      return a.id.localeCompare(b.id);
    });

    groupSessions.forEach((session, idx) => {
      const cap = capMap.get(session.category_snapshot) ?? DEFAULT_MONTHLY_CAP;
      const isWithinCap = idx < cap;
      const unitPrice = Number(session.unit_price_snapshot) || 0;
      const cappedAmount = isWithinCap ? unitPrice : 0;
      const uncappedAmount = unitPrice;
      const activeAmount = applyZoomCap ? cappedAmount : uncappedAmount;
      const coachProfile = coachMap.get(session.coach_id);

      annotatedSessions.push({
        ...session,
        effectiveCap: cap,
        sessionIndexInGroup: idx + 1,
        isWithinCap,
        cappedAmount,
        uncappedAmount,
        activeAmount,
        resolvedStudentName:
          session.student?.full_name || session.student_name_snapshot || "Bilinmeyen Öğrenci",
        resolvedCoachName:
          session.coach?.full_name || coachProfile?.full_name || "Bilinmeyen Koç",
      });
    });
  }

  // Tarih ve saat azalan sırayla tut (tablo ve Excel detay sayfası için)
  annotatedSessions.sort((a, b) => {
    const dateCmp = b.session_date.localeCompare(a.session_date);
    if (dateCmp !== 0) return dateCmp;
    const timeCmp = (b.session_time || "").localeCompare(a.session_time || "");
    if (timeCmp !== 0) return timeCmp;
    return b.created_at.localeCompare(a.created_at);
  });

  // Koç başına atanmış aktif öğrenci sayıları
  const assignedActiveByCoach = new Map<string, number>();
  for (const st of students) {
    if (st.status === "Aktif") {
      assignedActiveByCoach.set(
        st.assigned_coach_id,
        (assignedActiveByCoach.get(st.assigned_coach_id) ?? 0) + 1
      );
    }
  }

  // Özetlenecek koç listesi (kayıtlı koçlar + geçmiş görüşmesi olan ama listede eksik varsa onlar)
  const coachIds = new Set<string>();
  for (const c of coaches) {
    if (c.role === "coach") coachIds.add(c.id);
  }
  for (const s of annotatedSessions) {
    coachIds.add(s.coach_id);
  }

  const globalCurrentPeriodStudents = new Set<string>();
  const coachSummaries: CoachPayrollSummary[] = [];

  for (const coachId of coachIds) {
    const profile = coachMap.get(coachId);
    const coachSessions = annotatedSessions.filter((s) => s.coach_id === coachId);

    if (!includeZeroActivityCoaches && coachSessions.length === 0) {
      continue;
    }

    const currentStudentSet = new Set<string>();
    let currentPeriodRawZooms = 0;
    let currentPeriodCappedZooms = 0;
    let carryoverRawZooms = 0;
    let carryoverCappedZooms = 0;
    let cappedAmount = 0;
    let uncappedAmount = 0;

    for (const s of coachSessions) {
      if (s.is_carryover) {
        carryoverRawZooms += 1;
        if (s.isWithinCap) carryoverCappedZooms += 1;
      } else {
        currentStudentSet.add(s.student_id);
        globalCurrentPeriodStudents.add(s.student_id);
        currentPeriodRawZooms += 1;
        if (s.isWithinCap) currentPeriodCappedZooms += 1;
      }
      cappedAmount += s.cappedAmount;
      uncappedAmount += s.uncappedAmount;
    }

    const totalRawZooms = currentPeriodRawZooms + carryoverRawZooms;
    const totalCappedZooms = currentPeriodCappedZooms + carryoverCappedZooms;
    const activeZooms = applyZoomCap ? totalCappedZooms : totalRawZooms;
    const activeAmount = applyZoomCap ? cappedAmount : uncappedAmount;

    coachSummaries.push({
      coachId,
      coachName: profile?.full_name || coachSessions[0]?.resolvedCoachName || "Bilinmeyen Koç",
      coachEmail: profile?.email || "",
      specialty: profile?.specialty || "Belirtilmemiş",
      isActive: profile?.is_active ?? false,
      assignedActiveStudentCount: assignedActiveByCoach.get(coachId) ?? 0,
      currentPeriodStudentCount: currentStudentSet.size,
      currentPeriodRawZooms,
      currentPeriodCappedZooms,
      carryoverRawZooms,
      carryoverCappedZooms,
      totalRawZooms,
      totalCappedZooms,
      activeZooms,
      overCapZooms: totalRawZooms - totalCappedZooms,
      cappedAmount,
      uncappedAmount,
      activeAmount,
      overCapDifference: uncappedAmount - cappedAmount,
    });
  }

  coachSummaries.sort((a, b) => {
    if (b.activeAmount !== a.activeAmount) return b.activeAmount - a.activeAmount;
    if (b.totalRawZooms !== a.totalRawZooms) return b.totalRawZooms - a.totalRawZooms;
    return a.coachName.localeCompare(b.coachName, "tr");
  });

  const totalRawZooms = coachSummaries.reduce((acc, c) => acc + c.totalRawZooms, 0);
  const totalCappedZooms = coachSummaries.reduce((acc, c) => acc + c.totalCappedZooms, 0);
  const totalCarryoverZooms = coachSummaries.reduce((acc, c) => acc + c.carryoverRawZooms, 0);
  const totalCappedAmount = coachSummaries.reduce((acc, c) => acc + c.cappedAmount, 0);
  const totalUncappedAmount = coachSummaries.reduce((acc, c) => acc + c.uncappedAmount, 0);
  const activeCoachCount = coaches.filter((c) => c.role === "coach" && c.is_active).length;

  return {
    billingPeriod,
    applyZoomCap,
    categoryFilter,
    activeCoachCount,
    currentPeriodStudentCount: globalCurrentPeriodStudents.size,
    totalRawZooms,
    totalCappedZooms,
    totalCarryoverZooms,
    activeTotalZooms: applyZoomCap ? totalCappedZooms : totalRawZooms,
    totalCappedAmount,
    totalUncappedAmount,
    activeTotalAmount: applyZoomCap ? totalCappedAmount : totalUncappedAmount,
    overCapDifference: totalUncappedAmount - totalCappedAmount,
    coachSummaries,
    annotatedSessions,
  };
}

/**
 * Her öğrenci için seçilen dönemdeki Zoom ilerleme durumunu (örn. 3 / 4 Zoom) hesaplar.
 */
export function computeStudentProgressMap(
  students: Student[],
  sessions: ZoomSession[],
  billingPeriod: string,
  pricingRules: PricingRule[]
): Map<string, StudentPeriodProgress> {
  const capMap = buildCapMap(pricingRules);
  const progressMap = new Map<string, StudentPeriodProgress>();

  for (const st of students) {
    progressMap.set(st.id, {
      studentId: st.id,
      currentPeriodZooms: 0,
      carryoverZooms: 0,
      cap: capMap.get(st.category) ?? DEFAULT_MONTHLY_CAP,
      cappedZooms: 0,
      overCapZooms: 0,
    });
  }

  for (const s of sessions) {
    if (s.billing_period !== billingPeriod) continue;
    const entry = progressMap.get(s.student_id);
    if (!entry) continue;
    if (s.is_carryover) {
      entry.carryoverZooms += 1;
    } else {
      entry.currentPeriodZooms += 1;
    }
  }

  for (const entry of progressMap.values()) {
    entry.cappedZooms = Math.min(entry.currentPeriodZooms, entry.cap);
    entry.overCapZooms = Math.max(0, entry.currentPeriodZooms - entry.cap);
  }

  return progressMap;
}
