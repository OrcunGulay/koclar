const TR_MONTHS_LONG = [
  "Ocak",
  "Şubat",
  "Mart",
  "Nisan",
  "Mayıs",
  "Haziran",
  "Temmuz",
  "Ağustos",
  "Eylül",
  "Ekim",
  "Kasım",
  "Aralık",
] as const;

const TR_MONTHS_SHORT = [
  "Oca",
  "Şub",
  "Mar",
  "Nis",
  "May",
  "Haz",
  "Tem",
  "Ağu",
  "Eyl",
  "Eki",
  "Kas",
  "Ara",
] as const;

const PERIOD_REGEX = /^(\d{4})-(\d{2})-15_(\d{4})-(\d{2})-15$/;

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function addMonthsTo15th(year: number, month1Based: number, deltaMonths: number): {
  year: number;
  month: number;
} {
  const totalMonths = year * 12 + (month1Based - 1) + deltaMonths;
  const nextYear = Math.floor(totalMonths / 12);
  const nextMonth = ((totalMonths % 12) + 12) % 12 + 1;
  return { year: nextYear, month: nextMonth };
}

function format15th(year: number, month1Based: number): string {
  return `${year}-${pad2(month1Based)}-15`;
}

/**
 * Verilen tarihin (YYYY-MM-DD veya Date) ait olduğu 15'ten 15'e ödeme dönemini döndürür.
 * Örn:
 *   2026-11-15 -> "2026-11-15_2026-12-15"
 *   2026-12-14 -> "2026-11-15_2026-12-15"
 *   2026-12-15 -> "2026-12-15_2027-01-15"
 */
export function getBillingPeriodForDate(input: string | Date): string {
  let year: number;
  let month: number; // 1-12
  let day: number;

  if (typeof input === "string") {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(input.trim());
    if (!match) {
      throw new Error(`Geçersiz tarih formatı: ${input}`);
    }
    year = Number(match[1]);
    month = Number(match[2]);
    day = Number(match[3]);
  } else {
    year = input.getFullYear();
    month = input.getMonth() + 1;
    day = input.getDate();
  }

  if (day >= 15) {
    const end = addMonthsTo15th(year, month, 1);
    return `${format15th(year, month)}_${format15th(end.year, end.month)}`;
  }

  const start = addMonthsTo15th(year, month, -1);
  return `${format15th(start.year, start.month)}_${format15th(year, month)}`;
}

export function isValidBillingPeriod(period: string): boolean {
  return PERIOD_REGEX.test(period);
}

export function parseBillingPeriod(period: string): {
  startYear: number;
  startMonth: number;
  endYear: number;
  endMonth: number;
  startDate: string;
  endDate: string;
} | null {
  const match = PERIOD_REGEX.exec(period);
  if (!match) return null;

  const startYear = Number(match[1]);
  const startMonth = Number(match[2]);
  const endYear = Number(match[3]);
  const endMonth = Number(match[4]);

  return {
    startYear,
    startMonth,
    endYear,
    endMonth,
    startDate: `${match[1]}-${match[2]}-15`,
    endDate: `${match[3]}-${match[4]}-15`,
  };
}

/**
 * Dönem anahtarını okunaklı Türkçe etikete çevirir.
 * Örn: "2026-11-15_2026-12-15" -> "15 Kasım 2026 – 15 Aralık 2026"
 */
export function formatBillingPeriodLabel(period: string, short = false): string {
  const parsed = parseBillingPeriod(period);
  if (!parsed) return period;

  const months = short ? TR_MONTHS_SHORT : TR_MONTHS_LONG;
  const startMonthLabel = months[parsed.startMonth - 1];
  const endMonthLabel = months[parsed.endMonth - 1];

  if (short && parsed.startYear === parsed.endYear) {
    return `15 ${startMonthLabel} – 15 ${endMonthLabel} ${parsed.endYear}`;
  }

  return `15 ${startMonthLabel} ${parsed.startYear} – 15 ${endMonthLabel} ${parsed.endYear}`;
}

export function shiftBillingPeriod(period: string, deltaMonths: number): string {
  const parsed = parseBillingPeriod(period);
  if (!parsed) {
    throw new Error(`Geçersiz ödeme dönemi: ${period}`);
  }
  const nextStart = addMonthsTo15th(parsed.startYear, parsed.startMonth, deltaMonths);
  const nextEnd = addMonthsTo15th(nextStart.year, nextStart.month, 1);
  return `${format15th(nextStart.year, nextStart.month)}_${format15th(
    nextEnd.year,
    nextEnd.month
  )}`;
}

/**
 * Seçilebilir dönem listesi üretir (geçmiş 12 dönem + mevcut + gelecek 2 dönem + DB'deki dönemler).
 */
export function getSelectableBillingPeriods(
  referenceDate: Date = new Date(),
  extraPeriods: string[] = []
): string[] {
  const current = getBillingPeriodForDate(referenceDate);
  const set = new Set<string>();

  for (let offset = -12; offset <= 2; offset++) {
    set.add(shiftBillingPeriod(current, offset));
  }

  for (const p of extraPeriods) {
    if (isValidBillingPeriod(p)) {
      set.add(p);
    }
  }

  return Array.from(set).sort((a, b) => b.localeCompare(a));
}
