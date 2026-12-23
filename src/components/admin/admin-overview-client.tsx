"use client";

import { useMemo, useState } from "react";
import {
  FileSpreadsheet,
  Info,
  ShieldCheck,
  UserCheck,
  Users,
  Video,
  Wallet,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";
import { ActiveBadge, LockStatusBadge } from "@/components/ui/badges";
import { KpiCard } from "@/components/ui/kpi-card";
import { PeriodSelector } from "@/components/ui/period-selector";
import {
  formatBillingPeriodLabel,
  getSelectableBillingPeriods,
} from "@/lib/billing-period";
import { downloadPayrollExcel } from "@/lib/excel-export";
import { formatCurrencyTR } from "@/lib/format";
import { calculatePayroll } from "@/lib/payroll";
import { cn } from "@/lib/utils";
import {
  DEFAULT_CATEGORIES,
  type Category,
  type PayrollLock,
  type PricingRule,
  type Profile,
  type Student,
  type ZoomSession,
} from "@/types/database";

interface AdminOverviewClientProps {
  initialPeriod: string;
  coaches: Profile[];
  students: Student[];
  sessions: ZoomSession[];
  pricingRules: PricingRule[];
  payrollLocks: PayrollLock[];
}

export function AdminOverviewClient({
  initialPeriod,
  coaches,
  students,
  sessions,
  pricingRules,
  payrollLocks,
}: AdminOverviewClientProps) {
  const [selectedPeriod, setSelectedPeriod] = useState(initialPeriod);
  const [selectedCategory, setSelectedCategory] = useState<Category | "ALL">("ALL");
  const [applyZoomCap, setApplyZoomCap] = useState(true);

  const availableCategories = useMemo(() => {
    const set = new Set<string>(pricingRules.map((r) => r.category));
    for (const s of sessions) {
      if (s.category_snapshot) set.add(s.category_snapshot);
    }
    if (set.size === 0) {
      for (const c of DEFAULT_CATEGORIES) set.add(c);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "tr"));
  }, [pricingRules, sessions]);

  const lockedPeriods = useMemo(
    () => new Set(payrollLocks.filter((l) => l.is_locked).map((l) => l.billing_period)),
    [payrollLocks]
  );

  const selectablePeriods = useMemo(() => {
    const extra = [
      ...sessions.map((s) => s.billing_period),
      ...payrollLocks.map((l) => l.billing_period),
    ];
    return getSelectableBillingPeriods(new Date(), extra);
  }, [sessions, payrollLocks]);

  const payroll = useMemo(
    () =>
      calculatePayroll({
        billingPeriod: selectedPeriod,
        sessions,
        coaches,
        students,
        pricingRules,
        applyZoomCap,
        categoryFilter: selectedCategory,
        includeZeroActivityCoaches: true,
      }),
    [selectedPeriod, sessions, coaches, students, pricingRules, applyZoomCap, selectedCategory]
  );

  const chartData = useMemo(
    () =>
      payroll.coachSummaries
        .filter((c) => c.activeAmount > 0 || c.totalRawZooms > 0)
        .map((c) => ({
          name: c.coachName,
          tutar: c.activeAmount,
          sinirliTutar: c.cappedAmount,
          sinirsizTutar: c.uncappedAmount,
          zoom: c.activeZooms,
        })),
    [payroll.coachSummaries]
  );

  const capLabel = useMemo(() => {
    const uniqueCaps = Array.from(
      new Set(pricingRules.map((r) => Number(r.monthly_zoom_cap) || 4))
    );
    if (uniqueCaps.length === 1) return `${uniqueCaps[0]} Zoom Sınırı Aktif`;
    return "Zoom Sınırı Aktif";
  }, [pricingRules]);

  const isPeriodLocked = lockedPeriods.has(selectedPeriod);

  function handleExportExcel() {
    try {
      const fileName = downloadPayrollExcel(payroll);
      toast.success(`3 sayfalı Excel raporu indirildi: ${fileName}`);
    } catch {
      toast.error("Excel dosyası oluşturulurken bir hata oluştu.");
    }
  }

  return (
    <div className="space-y-6">
      {/* Üst Başlık ve Hızlı Aksiyonlar */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold text-[#1B365D] tracking-tight">
              Genel Bakış &amp; Aylık Hakediş
            </h1>
            <LockStatusBadge isLocked={isPeriodLocked} />
          </div>
          <p className="text-sm text-slate-500 mt-1">
            {formatBillingPeriodLabel(selectedPeriod)} dönemi koç hakediş ve görüşme
            özeti
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportExcel}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F766E] hover:bg-[#0c5f59] text-white text-sm font-semibold px-4 py-2.5 shadow-sm transition cursor-pointer shrink-0"
        >
          <FileSpreadsheet className="h-4 w-4" />
          Excel İndir (.xlsx)
        </button>
      </div>

      {/* Filtre Çubuğu: Dönem Seçici + Kategori + 4 Zoom Sınırı Anahtarı */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <PeriodSelector
            value={selectedPeriod}
            options={selectablePeriods}
            onChange={setSelectedPeriod}
            lockedPeriods={lockedPeriods}
          />

          <div className="inline-flex items-center rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setSelectedCategory("ALL")}
              className={cn(
                "rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer",
                selectedCategory === "ALL"
                  ? "bg-[#1B365D] text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              )}
            >
              Tümü
            </button>
            {availableCategories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer",
                  selectedCategory === cat
                    ? "bg-[#1B365D] text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                )}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {/* 4 Zoom Sınırı Aç/Kapa Anahtarı */}
        <div className="flex items-center justify-between lg:justify-end gap-3 rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2">
          <div className="flex items-center gap-2">
            <ShieldCheck
              className={cn(
                "h-4 w-4",
                applyZoomCap ? "text-[#0F766E]" : "text-amber-600"
              )}
            />
            <div>
              <p className="text-xs font-bold text-[#1B365D]">
                {applyZoomCap ? capLabel : "Sınırsız Görünüm"}
              </p>
              <p className="text-[11px] text-slate-500">
                {applyZoomCap
                  ? "Ödemeye esas MIN(ham, sınır)"
                  : "Tüm ham görüşmeler hesaplanıyor"}
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={applyZoomCap}
            aria-label="4 Zoom Sınırı Aktif / Sınırsız görünümü değiştir"
            onClick={() => setApplyZoomCap((prev) => !prev)}
            className={cn(
              "relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors cursor-pointer",
              applyZoomCap ? "bg-[#0F766E]" : "bg-amber-500"
            )}
          >
            <span
              className={cn(
                "pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition mt-0.5",
                applyZoomCap ? "translate-x-5.5" : "translate-x-0.5"
              )}
            />
          </button>
        </div>
      </div>

      {/* 4 KPI Kartı */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          label="Aktif Koç"
          value={payroll.activeCoachCount}
          subtext={`Toplam ${coaches.length} kayıtlı koç hesabı`}
          icon={<UserCheck className="h-5 w-5" />}
          accent="navy"
        />
        <KpiCard
          label="Bu Dönem Öğrenci Sayısı"
          value={payroll.currentPeriodStudentCount}
          subtext="Yalnızca bu dönem görüşülen benzersiz öğrenci (devirler hariç)"
          icon={<Users className="h-5 w-5" />}
          accent="emerald"
        />
        <KpiCard
          label="Toplam Zoom"
          value={payroll.activeTotalZooms}
          subtext={`Ham: ${payroll.totalRawZooms} • Sınırlı: ${payroll.totalCappedZooms}${
            payroll.totalCarryoverZooms > 0
              ? ` • Devir: ${payroll.totalCarryoverZooms}`
              : ""
          }`}
          icon={<Video className="h-5 w-5" />}
          accent="navy"
        />
        <KpiCard
          label="Genel Toplam Hakediş"
          value={formatCurrencyTR(payroll.activeTotalAmount)}
          subtext={
            payroll.overCapDifference > 0
              ? `Sınırlı: ${formatCurrencyTR(
                  payroll.totalCappedAmount
                )} • Sınırsız: ${formatCurrencyTR(payroll.totalUncappedAmount)}`
              : "Sınır üstü fark bulunmuyor"
          }
          icon={<Wallet className="h-5 w-5" />}
          accent="emerald"
        />
      </div>

      {/* Koç Bazlı Hakediş Yatay Çubuk Grafiği */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-5">
          <div>
            <h2 className="text-base font-bold text-[#1B365D]">
              Koç Bazlı Hakediş Dağılımı
            </h2>
            <p className="text-xs text-slate-500">
              {applyZoomCap
                ? "4 Zoom sınırına göre ödemeye esas tutarlar (TL)"
                : "Sınırsız ham görüşme tutarları (TL)"}
            </p>
          </div>
          {payroll.overCapDifference > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-amber-50 border border-amber-200 px-3 py-1 text-xs font-medium text-amber-900">
              <Info className="h-3.5 w-3.5 text-amber-600" />
              Sınır farkı: {formatCurrencyTR(payroll.overCapDifference)}
            </span>
          )}
        </div>

        {chartData.length === 0 ? (
          <div className="h-56 flex flex-col items-center justify-center text-center text-slate-400 border border-dashed border-slate-200 rounded-xl">
            <Video className="h-8 w-8 mb-2 opacity-50" />
            <p className="text-sm font-medium text-slate-500">
              Seçili dönem ve filtrede görüşme kaydı bulunamadı.
            </p>
          </div>
        ) : (
          <div
            className="w-full"
            style={{ height: Math.max(240, chartData.length * 56 + 48) }}
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                layout="vertical"
                margin={{ top: 8, right: 32, left: 16, bottom: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                <XAxis
                  type="number"
                  tickFormatter={(val: number) =>
                    new Intl.NumberFormat("tr-TR").format(val)
                  }
                  tick={{ fill: "#64748B", fontSize: 12 }}
                  axisLine={{ stroke: "#CBD5E1" }}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={150}
                  tick={{ fill: "#1B365D", fontSize: 12, fontWeight: 600 }}
                  axisLine={{ stroke: "#CBD5E1" }}
                />
                <Tooltip
                  cursor={{ fill: "#F1F5F9" }}
                  formatter={(value: number | string) => [
                    formatCurrencyTR(Number(value)),
                    applyZoomCap ? "Sınırlı Hakediş" : "Sınırsız Tutar",
                  ]}
                  contentStyle={{
                    borderRadius: "12px",
                    border: "1px solid #E2E8F0",
                    boxShadow: "0 4px 12px rgba(15, 23, 42, 0.08)",
                    fontSize: "13px",
                  }}
                />
                <Bar dataKey="tutar" radius={[0, 8, 8, 0]} barSize={28}>
                  {chartData.map((_, idx) => (
                    <Cell
                      key={idx}
                      fill={idx % 2 === 0 ? "#1B365D" : "#0F766E"}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Koç Bazlı Ödeme Özet Tablosu */}
      <div className="rounded-2xl bg-white border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[#1B365D]">
              Koç Bazlı Ödeme Özeti
            </h2>
            <p className="text-xs text-slate-500">
              Aktif öğrenci sayısı yalnızca mevcut dönem kayıtlarını sayar; toplam Zoom
              ve hakediş önceki ay devirlerini de içerir.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-5 py-3.5 font-semibold">Koç</th>
                <th className="px-4 py-3.5 font-semibold">Durum</th>
                <th className="px-4 py-3.5 font-semibold text-right">
                  Aktif Öğrenci (Bu Dönem)
                </th>
                <th className="px-4 py-3.5 font-semibold text-right">Devir Zoom</th>
                <th className="px-4 py-3.5 font-semibold text-right">Ham Zoom</th>
                <th className="px-4 py-3.5 font-semibold text-right">
                  Sınırlı Zoom
                </th>
                <th
                  className={cn(
                    "px-4 py-3.5 font-semibold text-right",
                    !applyZoomCap && "bg-amber-50/70 text-amber-900"
                  )}
                >
                  Sınırsız Tutar
                </th>
                <th
                  className={cn(
                    "px-5 py-3.5 font-semibold text-right",
                    applyZoomCap && "bg-emerald-50/70 text-[#0F766E]"
                  )}
                >
                  Sınırlı Hakediş
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {payroll.coachSummaries.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-6 py-10 text-center text-sm text-slate-500"
                  >
                    Henüz kayıtlı koç bulunmuyor.
                  </td>
                </tr>
              ) : (
                payroll.coachSummaries.map((c) => (
                  <tr key={c.coachId} className="hover:bg-slate-50/80 transition">
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-[#1B365D]">{c.coachName}</p>
                      <p className="text-xs text-slate-500">{c.specialty}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <ActiveBadge isActive={c.isActive} />
                    </td>
                    <td className="px-4 py-3.5 text-right font-semibold text-slate-800">
                      {c.currentPeriodStudentCount}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      {c.carryoverRawZooms > 0 ? (
                        <span className="inline-flex items-center rounded-md bg-amber-100 text-amber-900 px-2 py-0.5 text-xs font-semibold">
                          +{c.carryoverRawZooms}
                        </span>
                      ) : (
                        <span className="text-slate-400">0</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-right text-slate-700 font-medium">
                      {c.totalRawZooms}
                    </td>
                    <td className="px-4 py-3.5 text-right font-semibold text-[#1B365D]">
                      {c.totalCappedZooms}
                      {c.overCapZooms > 0 && (
                        <span className="ml-1 text-[11px] font-normal text-amber-700">
                          (-{c.overCapZooms})
                        </span>
                      )}
                    </td>
                    <td
                      className={cn(
                        "px-4 py-3.5 text-right font-medium",
                        !applyZoomCap
                          ? "bg-amber-50/60 font-bold text-amber-900"
                          : "text-slate-600"
                      )}
                    >
                      {formatCurrencyTR(c.uncappedAmount)}
                    </td>
                    <td
                      className={cn(
                        "px-5 py-3.5 text-right font-bold",
                        applyZoomCap
                          ? "bg-emerald-50/60 text-[#0F766E]"
                          : "text-slate-700"
                      )}
                    >
                      {formatCurrencyTR(c.cappedAmount)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {payroll.coachSummaries.length > 0 && (
              <tfoot className="bg-[#1B365D] text-white font-semibold">
                <tr>
                  <td className="px-5 py-3.5" colSpan={2}>
                    GENEL TOPLAM
                  </td>
                  <td className="px-4 py-3.5 text-right">
                    {payroll.currentPeriodStudentCount}
                  </td>
                  <td className="px-4 py-3.5 text-right">
                    {payroll.totalCarryoverZooms}
                  </td>
                  <td className="px-4 py-3.5 text-right">{payroll.totalRawZooms}</td>
                  <td className="px-4 py-3.5 text-right">
                    {payroll.totalCappedZooms}
                  </td>
                  <td className="px-4 py-3.5 text-right">
                    {formatCurrencyTR(payroll.totalUncappedAmount)}
                  </td>
                  <td className="px-5 py-3.5 text-right text-emerald-200">
                    {formatCurrencyTR(payroll.totalCappedAmount)}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>
    </div>
  );
}
