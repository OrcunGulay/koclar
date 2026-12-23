/**
 * Türkçe yerel ayarlara uygun tarih ve para birimi biçimlendiricileri.
 */

export function formatCurrencyTR(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const isWhole = Math.abs(safe - Math.round(safe)) < 0.005;
  const formatted = new Intl.NumberFormat("tr-TR", {
    minimumFractionDigits: isWhole ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(safe);
  return `${formatted} TL`;
}

/**
 * YYYY-MM-DD veya ISO tarih dizgesini GG.AA.YYYY formatına çevirir.
 */
export function formatDateTR(input: string | Date): string {
  if (typeof input === "string") {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(input.trim());
    if (match) {
      return `${match[3]}.${match[2]}.${match[1]}`;
    }
    const parsed = new Date(input);
    if (Number.isNaN(parsed.getTime())) return input;
    return formatDateFromDateObj(parsed);
  }
  return formatDateFromDateObj(input);
}

function formatDateFromDateObj(date: Date): string {
  const dd = String(date.getDate()).padStart(2, "0");
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const yyyy = date.getFullYear();
  return `${dd}.${mm}.${yyyy}`;
}

export function formatDateTimeTR(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  const datePart = formatDateFromDateObj(date);
  const hh = String(date.getHours()).padStart(2, "0");
  const min = String(date.getMinutes()).padStart(2, "0");
  return `${datePart} ${hh}:${min}`;
}

export function getTodayISODate(now: Date = new Date()): string {
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}
