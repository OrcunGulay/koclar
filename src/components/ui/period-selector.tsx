"use client";

import { CalendarRange, ChevronLeft, ChevronRight, Lock } from "lucide-react";
import {
  formatBillingPeriodLabel,
  shiftBillingPeriod,
} from "@/lib/billing-period";

interface PeriodSelectorProps {
  value: string;
  options: string[];
  onChange: (period: string) => void;
  lockedPeriods?: Set<string>;
}

export function PeriodSelector({
  value,
  options,
  onChange,
  lockedPeriods,
}: PeriodSelectorProps) {
  const isLocked = lockedPeriods?.has(value) ?? false;

  return (
    <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
      <button
        type="button"
        onClick={() => onChange(shiftBillingPeriod(value, -1))}
        aria-label="Önceki dönem"
        title="Önceki dönem"
        className="rounded-lg p-1.5 text-slate-500 hover:text-[#1B365D] hover:bg-slate-100 transition cursor-pointer"
      >
        <ChevronLeft className="h-4 w-4" />
      </button>

      <div className="relative flex items-center gap-1.5 px-1">
        <CalendarRange className="h-4 w-4 text-[#0F766E] shrink-0 hidden sm:block" />
        <select
          aria-label="Ödeme dönemi seçimi"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="bg-transparent text-sm font-semibold text-[#1B365D] pr-1 py-1 cursor-pointer focus:outline-none"
        >
          {!options.includes(value) && (
            <option value={value}>{formatBillingPeriodLabel(value)}</option>
          )}
          {options.map((period) => {
            const locked = lockedPeriods?.has(period);
            return (
              <option key={period} value={period}>
                {formatBillingPeriodLabel(period)}
                {locked ? " (Kilitli)" : ""}
              </option>
            );
          })}
        </select>
        {isLocked && (
          <span title="Bu ödeme dönemi kilitli">
            <Lock className="h-3.5 w-3.5 text-rose-600 shrink-0" />
          </span>
        )}
      </div>

      <button
        type="button"
        onClick={() => onChange(shiftBillingPeriod(value, 1))}
        aria-label="Sonraki dönem"
        title="Sonraki dönem"
        className="rounded-lg p-1.5 text-slate-500 hover:text-[#1B365D] hover:bg-slate-100 transition cursor-pointer"
      >
        <ChevronRight className="h-4 w-4" />
      </button>
    </div>
  );
}
