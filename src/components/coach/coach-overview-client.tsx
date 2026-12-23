"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  PlusCircle,
  UserCheck,
  Users,
  Video,
  Wallet,
} from "lucide-react";
import {
  CarryoverBadge,
  CategoryBadge,
  LockStatusBadge,
} from "@/components/ui/badges";
import { KpiCard } from "@/components/ui/kpi-card";
import { PeriodSelector } from "@/components/ui/period-selector";
import {
  formatBillingPeriodLabel,
  getSelectableBillingPeriods,
} from "@/lib/billing-period";
import { formatCurrencyTR, formatDateTR } from "@/lib/format";
import { calculatePayroll, computeStudentProgressMap } from "@/lib/payroll";
import type {
  PayrollLock,
  PricingRule,
  Profile,
  Student,
  ZoomSession,
} from "@/types/database";

interface CoachOverviewClientProps {
  profile: Profile;
  initialPeriod: string;
  students: Student[];
  sessions: ZoomSession[];
  pricingRules: PricingRule[];
  payrollLocks: PayrollLock[];
}

export function CoachOverviewClient({
  profile,
  initialPeriod,
  students,
  sessions,
  pricingRules,
  payrollLocks,
}: CoachOverviewClientProps) {
  const [selectedPeriod, setSelectedPeriod] = useState(initialPeriod);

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
        coaches: [profile],
        students,
        pricingRules,
        applyZoomCap: true,
      }),
    [selectedPeriod, sessions, profile, students, pricingRules]
  );

  const mySummary = payroll.coachSummaries[0];
  const activeStudents = useMemo(
    () => students.filter((s) => s.status === "Aktif"),
    [students]
  );

  const progressMap = useMemo(
    () =>
      computeStudentProgressMap(
        activeStudents,
        sessions,
        selectedPeriod,
        pricingRules
      ),
    [activeStudents, sessions, selectedPeriod, pricingRules]
  );

  const isLocked = lockedPeriods.has(selectedPeriod);

  return (
    <div className="space-y-6">
      {/* Üst Başlık */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold text-[#1B365D] tracking-tight">
              Hoş geldiniz, {profile.full_name}
            </h1>
            <LockStatusBadge isLocked={isLocked} />
          </div>
          <p className="text-sm text-slate-500 mt-1">
            {formatBillingPeriodLabel(selectedPeriod)} dönemi kişisel özetiniz ve
            tahmini hakedişiniz
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <PeriodSelector
            value={selectedPeriod}
            options={selectablePeriods}
            onChange={setSelectedPeriod}
            lockedPeriods={lockedPeriods}
          />
          <Link
            href="/koc/gorusmeler"
            className="inline-flex items-center gap-2 rounded-xl bg-[#0F766E] hover:bg-[#0c5f59] text-white text-sm font-semibold px-4 py-2.5 shadow-sm transition"
          >
            <PlusCircle className="h-4 w-4" />
            Görüşme Ekle
          </Link>
        </div>
      </div>

      {/* 4 KPI Kartı */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          label="Aktif Öğrencilerim"
          value={activeStudents.length}
          subtext={`Toplam ${students.length} atanmış öğrenci`}
          icon={<Users className="h-5 w-5" />}
          accent="navy"
        />
        <KpiCard
          label="Bu Dönem Görüşülen Öğrenci"
          value={mySummary?.currentPeriodStudentCount ?? 0}
          subtext="Yalnızca mevcut dönem görüşmeleri (devirler hariç)"
          icon={<UserCheck className="h-5 w-5" />}
          accent="emerald"
        />
        <KpiCard
          label="Bu Dönem Zoom Sayısı"
          value={mySummary?.totalCappedZooms ?? 0}
          subtext={`4 Sınırlı: ${mySummary?.totalCappedZooms ?? 0} • Ham: ${
            mySummary?.totalRawZooms ?? 0
          }${
            (mySummary?.carryoverRawZooms ?? 0) > 0
              ? ` • Devir: +${mySummary?.carryoverRawZooms}`
              : ""
          }`}
          icon={<Video className="h-5 w-5" />}
          accent="navy"
        />
        <KpiCard
          label="Tahmini Hakediş"
          value={formatCurrencyTR(mySummary?.cappedAmount ?? 0)}
          subtext={
            (mySummary?.overCapDifference ?? 0) > 0
              ? `Ham sınırsız karşılığı: ${formatCurrencyTR(
                  mySummary?.uncappedAmount ?? 0
                )}`
              : "4 Zoom sınırına göre hesaplanmıştır"
          }
          icon={<Wallet className="h-5 w-5" />}
          accent="emerald"
        />
      </div>

      {/* Alt İki Sütun: Öğrenci İlerleme Özeti + Dönem Son Görüşmelerim */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Aktif Öğrencilerim İlerleme */}
        <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-[#1B365D]">
                Öğrenci Görüşme İlerlemesi
              </h2>
              <p className="text-xs text-slate-500">
                Seçili dönem için 4 Zoom ilerleme durumu
              </p>
            </div>
            <Link
              href="/koc/ogrencilerim"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F766E] hover:underline"
            >
              Tümünü Gör
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {activeStudents.length === 0 ? (
            <p className="text-sm text-slate-500 py-8 text-center">
              Size atanmış aktif öğrenci bulunmuyor.
            </p>
          ) : (
            <div className="space-y-3.5">
              {activeStudents.slice(0, 6).map((st) => {
                const prog = progressMap.get(st.id);
                const count = prog?.currentPeriodZooms ?? 0;
                const cap = prog?.cap ?? 4;
                const pct = Math.min(100, Math.round((count / cap) * 100));

                return (
                  <div
                    key={st.id}
                    className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <p className="font-semibold text-sm text-[#1B365D] truncate">
                          {st.full_name}
                        </p>
                        <CategoryBadge category={st.category} />
                      </div>
                      <span className="text-xs font-bold text-slate-700 shrink-0">
                        {count} / {cap} Zoom
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${pct}%`,
                          backgroundColor:
                            count > cap
                              ? "#D97706"
                              : count === cap
                              ? "#1B365D"
                              : "#0F766E",
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Seçili Dönem Görüşmelerim */}
        <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-[#1B365D]">
                Dönem Görüşmelerim
              </h2>
              <p className="text-xs text-slate-500">
                {payroll.annotatedSessions.length} kayıt bulundu
              </p>
            </div>
            <Link
              href="/koc/gorusmeler"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F766E] hover:underline"
            >
              Görüşme Yönetimi
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {payroll.annotatedSessions.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-xl">
              Bu dönem için henüz görüşme kaydınız yok.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {payroll.annotatedSessions.slice(0, 7).map((s) => (
                <div
                  key={s.id}
                  className="py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-semibold text-sm text-[#1B365D] truncate">
                        {s.resolvedStudentName}
                      </p>
                      <CategoryBadge category={s.category_snapshot} />
                      {s.is_carryover && <CarryoverBadge isCarryover />}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5 truncate">
                      {formatDateTR(s.session_date)}
                      {s.session_time ? ` • ${s.session_time}` : ""}
                      {s.notes ? ` • ${s.notes}` : ""}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-bold text-[#0F766E]">
                      {formatCurrencyTR(s.cappedAmount)}
                    </p>
                    {!s.isWithinCap && (
                      <p className="text-[10px] font-semibold text-amber-700">
                        Sınır Üstü ({s.sessionIndexInGroup}/{s.effectiveCap})
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
