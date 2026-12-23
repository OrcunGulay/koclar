import { describe, expect, it } from "vitest";
import {
  formatBillingPeriodLabel,
  getBillingPeriodForDate,
  parseBillingPeriod,
  shiftBillingPeriod,
} from "@/lib/billing-period";
import { formatCurrencyTR, formatDateTR } from "@/lib/format";

describe("15'ten 15'e Ödeme Dönemi Mantığı", () => {
  it("15'i ve sonrası aynı ayın 15'inden sonraki ayın 15'ine atanır", () => {
    expect(getBillingPeriodForDate("2026-11-15")).toBe("2026-11-15_2026-12-15");
    expect(getBillingPeriodForDate("2026-11-30")).toBe("2026-11-15_2026-12-15");
    expect(getBillingPeriodForDate("2026-12-14")).toBe("2026-11-15_2026-12-15");
  });

  it("yıl geçişlerini (Aralık -> Ocak ve Ocak -> Aralık) doğru hesaplar", () => {
    expect(getBillingPeriodForDate("2026-12-15")).toBe("2026-12-15_2027-01-15");
    expect(getBillingPeriodForDate("2027-01-05")).toBe("2026-12-15_2027-01-15");
    expect(getBillingPeriodForDate("2027-01-14")).toBe("2026-12-15_2027-01-15");
    expect(getBillingPeriodForDate("2027-01-15")).toBe("2027-01-15_2027-02-15");
  });

  it("dönem etiketini Türkçe doğru biçimlendirir", () => {
    expect(formatBillingPeriodLabel("2026-11-15_2026-12-15")).toBe(
      "15 Kasım 2026 – 15 Aralık 2026"
    );
    expect(formatBillingPeriodLabel("2026-11-15_2026-12-15", true)).toBe(
      "15 Kas – 15 Ara 2026"
    );
    expect(formatBillingPeriodLabel("2026-12-15_2027-01-15", true)).toBe(
      "15 Ara 2026 – 15 Oca 2027"
    );
  });

  it("dönem kaydırma (ileri/geri) işlemini doğru yapar", () => {
    expect(shiftBillingPeriod("2026-11-15_2026-12-15", 1)).toBe("2026-12-15_2027-01-15");
    expect(shiftBillingPeriod("2026-12-15_2027-01-15", 1)).toBe("2027-01-15_2027-02-15");
    expect(shiftBillingPeriod("2027-01-15_2027-02-15", -1)).toBe("2026-12-15_2027-01-15");
  });

  it("geçersiz dönem anahtarını reddeder", () => {
    expect(parseBillingPeriod("2026-11-01_2026-12-01")).toBeNull();
  });
});

describe("Türkçe Yerel Biçimlendirme", () => {
  it("para birimini Türkçe formatlar", () => {
    expect(formatCurrencyTR(12600)).toBe("12.600 TL");
    expect(formatCurrencyTR(300)).toBe("300 TL");
    expect(formatCurrencyTR(1250.5)).toBe("1.250,50 TL");
  });

  it("tarihi GG.AA.YYYY olarak biçimlendirir", () => {
    expect(formatDateTR("2026-11-15")).toBe("15.11.2026");
    expect(formatDateTR("2026-01-05")).toBe("05.01.2026");
  });
});
