import * as XLSX from "xlsx";
import { formatBillingPeriodLabel } from "@/lib/billing-period";
import { formatDateTR } from "@/lib/format";
import type { PayrollCalculationResult } from "@/lib/payroll";

/**
 * 3 sayfalı gerçek .xlsx çalışma kitabı oluşturur:
 *   1. Ödeme Özeti
 *   2. Toplantı Detayları
 *   3. Koç Durumları
 */
export function buildPayrollWorkbook(result: PayrollCalculationResult): XLSX.WorkBook {
  const wb = XLSX.utils.book_new();
  const periodLabel = formatBillingPeriodLabel(result.billingPeriod);
  const capModeLabel = result.applyZoomCap
    ? "4 Zoom Sınırı Aktif"
    : "Sınırsız Görünüm";

  // ---------------------------------------------------------------------------
  // Sayfa 1: Ödeme Özeti
  // ---------------------------------------------------------------------------
  const summaryRows: (string | number)[][] = [
    ["KOÇLUK PLATFORMU — AYLIK HAKEDİŞ ÖDEME ÖZETİ"],
    ["Ödeme Dönemi:", periodLabel, "", "Hesaplama Modu:", capModeLabel],
    [
      "Kategori Filtresi:",
      result.categoryFilter === "ALL" ? "Tüm Kategoriler" : result.categoryFilter,
      "",
      "Aktif Öğrenci (Bu Dönem):",
      result.currentPeriodStudentCount,
    ],
    [],
    [
      "Koç Adı",
      "Uzmanlık",
      "Durum",
      "Aktif Öğrenci (Bu Dönem)",
      "Bu Dönem Zoom (Ham)",
      "Önceki Ay Devir Zoom",
      "Toplam Ham Zoom",
      "Sınırlı Zoom (Ödemeye Esas)",
      "Sınırsız Tutar (TL)",
      "Sınırlı Hakediş (TL)",
      "Seçili Görünüm Hakedişi (TL)",
    ],
  ];

  for (const c of result.coachSummaries) {
    summaryRows.push([
      c.coachName,
      c.specialty,
      c.isActive ? "Aktif" : "Pasif",
      c.currentPeriodStudentCount,
      c.currentPeriodRawZooms,
      c.carryoverRawZooms,
      c.totalRawZooms,
      c.totalCappedZooms,
      c.uncappedAmount,
      c.cappedAmount,
      c.activeAmount,
    ]);
  }

  summaryRows.push([
    "GENEL TOPLAM",
    "",
    `${result.activeCoachCount} Aktif Koç`,
    result.currentPeriodStudentCount,
    result.totalRawZooms - result.totalCarryoverZooms,
    result.totalCarryoverZooms,
    result.totalRawZooms,
    result.totalCappedZooms,
    result.totalUncappedAmount,
    result.totalCappedAmount,
    result.activeTotalAmount,
  ]);

  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary["!cols"] = [
    { wch: 24 },
    { wch: 16 },
    { wch: 14 },
    { wch: 24 },
    { wch: 20 },
    { wch: 20 },
    { wch: 18 },
    { wch: 26 },
    { wch: 20 },
    { wch: 20 },
    { wch: 24 },
  ];
  XLSX.utils.book_append_sheet(wb, wsSummary, "Ödeme Özeti");

  // ---------------------------------------------------------------------------
  // Sayfa 2: Toplantı Detayları
  // ---------------------------------------------------------------------------
  const detailRows: (string | number)[][] = [
    [
      "Tarih",
      "Saat",
      "Ödeme Dönemi",
      "Koç Adı",
      "Öğrenci Adı",
      "Kategori",
      "Kayıt Türü",
      "Grup Sırası",
      "Birim Ücret (TL)",
      "Sınır Durumu",
      "Sınırlı Tutar (TL)",
      "Sınırsız Tutar (TL)",
      "Notlar",
    ],
  ];

  for (const s of result.annotatedSessions) {
    detailRows.push([
      formatDateTR(s.session_date),
      s.session_time || "—",
      periodLabel,
      s.resolvedCoachName,
      s.resolvedStudentName,
      s.category_snapshot,
      s.is_carryover ? "Önceki Ay Devir" : "Bu Dönem",
      `${s.sessionIndexInGroup} / ${s.effectiveCap}`,
      Number(s.unit_price_snapshot),
      s.isWithinCap ? "Ödemeye Dahil" : "Sınır Üstü",
      s.cappedAmount,
      s.uncappedAmount,
      s.notes || "",
    ]);
  }

  const wsDetails = XLSX.utils.aoa_to_sheet(detailRows);
  wsDetails["!cols"] = [
    { wch: 14 },
    { wch: 10 },
    { wch: 28 },
    { wch: 22 },
    { wch: 22 },
    { wch: 14 },
    { wch: 18 },
    { wch: 12 },
    { wch: 16 },
    { wch: 16 },
    { wch: 18 },
    { wch: 18 },
    { wch: 36 },
  ];
  XLSX.utils.book_append_sheet(wb, wsDetails, "Toplantı Detayları");

  // ---------------------------------------------------------------------------
  // Sayfa 3: Koç Durumları
  // ---------------------------------------------------------------------------
  const coachRows: (string | number)[][] = [
    [
      "Koç Adı",
      "E-posta",
      "Uzmanlık",
      "Hesap Durumu",
      "Atanmış Aktif Öğrenci",
      "Bu Dönem Görüşülen Öğrenci",
      "Toplam Zoom (Ham)",
      "Ödemeye Esas Zoom",
      "Sınır Üstü Zoom",
      "Dönem Hakedişi (TL)",
    ],
  ];

  for (const c of result.coachSummaries) {
    coachRows.push([
      c.coachName,
      c.coachEmail,
      c.specialty,
      c.isActive ? "Aktif" : "Pasif",
      c.assignedActiveStudentCount,
      c.currentPeriodStudentCount,
      c.totalRawZooms,
      c.totalCappedZooms,
      c.overCapZooms,
      c.activeAmount,
    ]);
  }

  const wsCoaches = XLSX.utils.aoa_to_sheet(coachRows);
  wsCoaches["!cols"] = [
    { wch: 24 },
    { wch: 30 },
    { wch: 16 },
    { wch: 14 },
    { wch: 22 },
    { wch: 26 },
    { wch: 18 },
    { wch: 20 },
    { wch: 16 },
    { wch: 20 },
  ];
  XLSX.utils.book_append_sheet(wb, wsCoaches, "Koç Durumları");

  return wb;
}

/**
 * İstemci tarafında .xlsx dosyasını tarayıcıdan indirir.
 */
export function downloadPayrollExcel(result: PayrollCalculationResult): string {
  const wb = buildPayrollWorkbook(result);
  const modeSuffix = result.applyZoomCap ? "sinirli" : "sinirsiz";
  const fileName = `hakedis_${result.billingPeriod}_${modeSuffix}.xlsx`;
  XLSX.writeFile(wb, fileName);
  return fileName;
}
