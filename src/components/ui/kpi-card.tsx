import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface KpiCardProps {
  label: string;
  value: string | number;
  subtext?: string;
  icon: ReactNode;
  accent?: "navy" | "emerald" | "slate" | "amber";
}

const ACCENT_MAP = {
  navy: "bg-[#1B365D]/10 text-[#1B365D]",
  emerald: "bg-[#0F766E]/10 text-[#0F766E]",
  slate: "bg-slate-100 text-slate-700",
  amber: "bg-amber-100 text-amber-700",
};

export function KpiCard({
  label,
  value,
  subtext,
  icon,
  accent = "navy",
}: KpiCardProps) {
  return (
    <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs hover:shadow-sm transition">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            {label}
          </p>
          <p className="mt-2 text-2xl font-bold text-[#1B365D] tracking-tight truncate">
            {value}
          </p>
        </div>
        <div
          className={cn(
            "h-10 w-10 rounded-xl flex items-center justify-center shrink-0",
            ACCENT_MAP[accent]
          )}
        >
          {icon}
        </div>
      </div>
      {subtext && (
        <p className="mt-3 text-xs text-slate-500 leading-relaxed border-t border-slate-100 pt-2.5">
          {subtext}
        </p>
      )}
    </div>
  );
}
