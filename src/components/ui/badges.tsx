import { Lock, LockOpen } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Category, StudentStatus } from "@/types/database";

const PRESET_CATEGORY_STYLES: Record<string, string> = {
  DUS: "bg-[#1B365D]/10 text-[#1B365D] border-[#1B365D]/20",
  TUS: "bg-indigo-50 text-indigo-800 border-indigo-200",
  Komite: "bg-[#0F766E]/10 text-[#0F766E] border-[#0F766E]/25",
  YKS: "bg-amber-50 text-amber-800 border-amber-200",
};

const DYNAMIC_CATEGORY_PALETTE = [
  "bg-sky-50 text-sky-800 border-sky-200",
  "bg-purple-50 text-purple-800 border-purple-200",
  "bg-teal-50 text-teal-800 border-teal-200",
  "bg-rose-50 text-rose-800 border-rose-200",
  "bg-cyan-50 text-cyan-800 border-cyan-200",
];

function getCategoryStyle(category: string): string {
  if (PRESET_CATEGORY_STYLES[category]) {
    return PRESET_CATEGORY_STYLES[category];
  }
  let hash = 0;
  for (let i = 0; i < category.length; i++) {
    hash = (hash * 31 + category.charCodeAt(i)) >>> 0;
  }
  return DYNAMIC_CATEGORY_PALETTE[hash % DYNAMIC_CATEGORY_PALETTE.length];
}

const STATUS_STYLES: Record<StudentStatus, string> = {
  Aktif: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Tamamlandı: "bg-sky-50 text-sky-700 border-sky-200",
  Pasif: "bg-slate-100 text-slate-600 border-slate-200",
};

export function CategoryBadge({ category }: { category: Category }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold",
        getCategoryStyle(category)
      )}
    >
      {category}
    </span>
  );
}

export function StatusBadge({ status }: { status: StudentStatus }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium",
        STATUS_STYLES[status]
      )}
    >
      <span
        className={cn(
          "h-1.5 w-1.5 rounded-full",
          status === "Aktif"
            ? "bg-emerald-600"
            : status === "Tamamlandı"
            ? "bg-sky-600"
            : "bg-slate-400"
        )}
      />
      {status}
    </span>
  );
}

export function ActiveBadge({ isActive }: { isActive: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium",
        isActive
          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
          : "bg-rose-50 text-rose-700 border-rose-200"
      )}
    >
      <span
        className={cn(
          "h-1.5 w-1.5 rounded-full",
          isActive ? "bg-emerald-600" : "bg-rose-500"
        )}
      />
      {isActive ? "Aktif" : "Pasif"}
    </span>
  );
}

export function CarryoverBadge({ isCarryover }: { isCarryover: boolean }) {
  if (!isCarryover) {
    return (
      <span className="inline-flex items-center rounded-md bg-slate-100 text-slate-700 px-2 py-0.5 text-xs font-medium">
        Bu Dönem
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-md bg-amber-100 text-amber-900 border border-amber-200 px-2 py-0.5 text-xs font-semibold">
      Önceki Ay Devir
    </span>
  );
}

export function LockStatusBadge({ isLocked }: { isLocked: boolean }) {
  if (isLocked) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 border border-rose-200 px-3 py-1 text-xs font-semibold text-rose-700">
        <Lock className="h-3.5 w-3.5" />
        Dönem Kilitli
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-semibold text-[#0F766E]">
      <LockOpen className="h-3.5 w-3.5" />
      Dönem Açık
    </span>
  );
}
