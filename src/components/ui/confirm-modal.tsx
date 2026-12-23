"use client";

import { AlertTriangle, HelpCircle } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { cn } from "@/lib/utils";

interface ConfirmModalProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "danger" | "warning" | "primary";
  loading?: boolean;
}

export function ConfirmModal({
  open,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = "Onayla",
  cancelLabel = "Vazgeç",
  variant = "primary",
  loading = false,
}: ConfirmModalProps) {
  const isDanger = variant === "danger";
  const isWarning = variant === "warning";

  return (
    <Modal open={open} onClose={onClose} title={title} maxWidthClass="max-w-md">
      <div className="flex items-start gap-3.5">
        <div
          className={cn(
            "h-10 w-10 rounded-xl flex items-center justify-center shrink-0",
            isDanger
              ? "bg-rose-100 text-rose-700"
              : isWarning
              ? "bg-amber-100 text-amber-700"
              : "bg-emerald-100 text-[#0F766E]"
          )}
        >
          {isDanger || isWarning ? (
            <AlertTriangle className="h-5 w-5" />
          ) : (
            <HelpCircle className="h-5 w-5" />
          )}
        </div>
        <p className="text-sm text-slate-600 leading-relaxed pt-0.5">{message}</p>
      </div>

      <div className="mt-6 flex items-center justify-end gap-2.5">
        <button
          type="button"
          onClick={onClose}
          disabled={loading}
          className="rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-4 py-2 text-sm font-medium text-slate-700 transition cursor-pointer disabled:opacity-50"
        >
          {cancelLabel}
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={loading}
          className={cn(
            "rounded-xl px-4 py-2 text-sm font-semibold text-white transition cursor-pointer disabled:opacity-50",
            isDanger
              ? "bg-rose-600 hover:bg-rose-700"
              : isWarning
              ? "bg-amber-600 hover:bg-amber-700"
              : "bg-[#1B365D] hover:bg-[#152b4a]"
          )}
        >
          {loading ? "İşleniyor..." : confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
