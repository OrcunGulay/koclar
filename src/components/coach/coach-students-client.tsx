"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Phone, PlusCircle, Search, Users } from "lucide-react";
import { CategoryBadge, StatusBadge } from "@/components/ui/badges";
import { PeriodSelector } from "@/components/ui/period-selector";
import {
  formatBillingPeriodLabel,
  getSelectableBillingPeriods,
} from "@/lib/billing-period";
import { computeStudentProgressMap } from "@/lib/payroll";
import {
  STUDENT_STATUSES,
  type PricingRule,
  type Student,
  type StudentStatus,
  type ZoomSession,
} from "@/types/database";

interface CoachStudentsClientProps {
  initialPeriod: string;
  students: Student[];
  sessions: ZoomSession[];
  pricingRules: PricingRule[];
}

export function CoachStudentsClient({
  initialPeriod,
  students,
  sessions,
  pricingRules,
}: CoachStudentsClientProps) {
  const [selectedPeriod, setSelectedPeriod] = useState(initialPeriod);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StudentStatus | "ALL">("ALL");

  const selectablePeriods = useMemo(
    () =>
      getSelectableBillingPeriods(
        new Date(),
        sessions.map((s) => s.billing_period)
      ),
    [sessions]
  );

  const progressMap = useMemo(
    () =>
      computeStudentProgressMap(students, sessions, selectedPeriod, pricingRules),
    [students, sessions, selectedPeriod, pricingRules]
  );

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLocaleLowerCase("tr");
    return students.filter((st) => {
      if (statusFilter !== "ALL" && st.status !== statusFilter) return false;
      if (q) {
        const hay = `${st.full_name} ${st.phone ?? ""} ${st.package_name} ${st.notes}`.toLocaleLowerCase(
          "tr"
        );
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [students, search, statusFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#1B365D] tracking-tight">
            Öğrencilerim
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Yalnızca size atanmış {students.length} öğrenci • Dönem:{" "}
            {formatBillingPeriodLabel(selectedPeriod, true)}
          </p>
        </div>

        <PeriodSelector
          value={selectedPeriod}
          options={selectablePeriods}
          onChange={setSelectedPeriod}
        />
      </div>

      {/* Arama ve Durum Filtresi */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Öğrenci adı, telefon, paket veya not ara..."
            className="w-full rounded-xl border border-slate-300 pl-9 pr-3 py-2 text-sm"
          />
        </div>

        <select
          aria-label="Durum filtresi"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as StudentStatus | "ALL")}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 sm:w-48"
        >
          <option value="ALL">Tüm Durumlar</option>
          {STUDENT_STATUSES.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>
      </div>

      {/* Öğrenci Kartları */}
      {filteredStudents.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-12 text-center">
          <Users className="h-10 w-10 text-slate-300 mx-auto mb-3" />
          <p className="text-sm font-semibold text-slate-700">
            Görüntülenecek öğrenci bulunamadı.
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Filtreleri temizleyebilir veya yeni öğrenci ataması için yöneticinizle
            iletişime geçebilirsiniz.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredStudents.map((st) => {
            const prog = progressMap.get(st.id);
            const currentCount = prog?.currentPeriodZooms ?? 0;
            const carryoverCount = prog?.carryoverZooms ?? 0;
            const cap = prog?.cap ?? 4;
            const pct = Math.min(100, Math.round((currentCount / cap) * 100));

            return (
              <div
                key={st.id}
                className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs hover:shadow-sm transition flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold text-[#1B365D]">
                        {st.full_name}
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {st.package_name}
                      </p>
                      {st.phone && (
                        <a
                          href={`tel:${st.phone.replace(/\s+/g, "")}`}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#0F766E] hover:underline mt-1"
                        >
                          <Phone className="h-3 w-3" />
                          {st.phone}
                        </a>
                      )}
                    </div>
                    <StatusBadge status={st.status} />
                  </div>

                  <div className="mt-3 flex items-center gap-2 flex-wrap">
                    <CategoryBadge category={st.category} />
                    {carryoverCount > 0 && (
                      <span className="inline-flex items-center rounded-md bg-amber-100 text-amber-900 px-2 py-0.5 text-[11px] font-semibold">
                        +{carryoverCount} Devir
                      </span>
                    )}
                  </div>

                  {st.notes && (
                    <p className="mt-3 text-xs text-slate-600 bg-slate-50 rounded-xl p-2.5 border border-slate-100 leading-relaxed">
                      {st.notes}
                    </p>
                  )}
                </div>

                <div className="space-y-3 pt-3 border-t border-slate-100">
                  <div>
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="font-medium text-slate-500">
                        Bu Dönem Görüşme
                      </span>
                      <span className="font-bold text-[#1B365D]">
                        {currentCount} / {cap} Zoom
                        {currentCount > cap && (
                          <span className="ml-1 text-amber-700 font-semibold">
                            (Sınır üstü +{currentCount - cap})
                          </span>
                        )}
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${pct}%`,
                          backgroundColor:
                            currentCount > cap
                              ? "#D97706"
                              : currentCount === cap
                              ? "#1B365D"
                              : "#0F766E",
                        }}
                      />
                    </div>
                  </div>

                  {st.status === "Aktif" && (
                    <Link
                      href={`/koc/gorusmeler?ogrenci=${st.id}`}
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0F766E]/10 hover:bg-[#0F766E] text-[#0F766E] hover:text-white text-xs font-semibold py-2 px-3 transition"
                    >
                      <PlusCircle className="h-3.5 w-3.5" />
                      Hızlı Zoom Kaydı Ekle
                    </Link>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
