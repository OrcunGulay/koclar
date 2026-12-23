"use client";

import { useMemo, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  CalendarPlus,
  Clock,
  Lock,
  Pencil,
  Search,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  CarryoverBadge,
  CategoryBadge,
  LockStatusBadge,
} from "@/components/ui/badges";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { Modal } from "@/components/ui/modal";
import { PeriodSelector } from "@/components/ui/period-selector";
import {
  formatBillingPeriodLabel,
  getBillingPeriodForDate,
  getSelectableBillingPeriods,
} from "@/lib/billing-period";
import { formatCurrencyTR, formatDateTR, getTodayISODate } from "@/lib/format";
import { calculatePayroll } from "@/lib/payroll";
import type {
  PayrollLock,
  PricingRule,
  Profile,
  Student,
  ZoomSession,
} from "@/types/database";

interface CoachSessionsClientProps {
  profile: Profile;
  initialPeriod: string;
  initialStudentId: string;
  students: Student[];
  initialSessions: ZoomSession[];
  pricingRules: PricingRule[];
  payrollLocks: PayrollLock[];
}

export function CoachSessionsClient({
  profile,
  initialPeriod,
  initialStudentId,
  students,
  initialSessions,
  pricingRules,
  payrollLocks,
}: CoachSessionsClientProps) {
  const [sessions, setSessions] = useState<ZoomSession[]>(initialSessions);
  const [selectedPeriod, setSelectedPeriod] = useState(initialPeriod);
  const [search, setSearch] = useState("");

  // Hızlı görüşme ekleme formu
  const [studentId, setStudentId] = useState(initialStudentId);
  const [sessionDate, setSessionDate] = useState(getTodayISODate());
  const [sessionTime, setSessionTime] = useState("19:00");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Düzenleme modalı
  const [editingSession, setEditingSession] = useState<ZoomSession | null>(null);
  const [editDate, setEditDate] = useState("");
  const [editTime, setEditTime] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  // Silme onay modalı
  const [deletingSession, setDeletingSession] = useState<ZoomSession | null>(null);
  const [deleting, setDeleting] = useState(false);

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

  const formBillingPeriod = useMemo(() => {
    try {
      return getBillingPeriodForDate(sessionDate);
    } catch {
      return selectedPeriod;
    }
  }, [sessionDate, selectedPeriod]);

  const isFormPeriodLocked = lockedPeriods.has(formBillingPeriod);
  const isSelectedPeriodLocked = lockedPeriods.has(selectedPeriod);

  // Mükerrer kayıt canlı uyarısı
  const isDuplicateDate = useMemo(() => {
    if (!studentId || !sessionDate) return false;
    return sessions.some(
      (s) => s.student_id === studentId && s.session_date === sessionDate
    );
  }, [sessions, studentId, sessionDate]);

  const selectedStudent = useMemo(
    () => students.find((s) => s.id === studentId) ?? null,
    [students, studentId]
  );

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

  const filteredHistory = useMemo(() => {
    const q = search.trim().toLocaleLowerCase("tr");
    return payroll.annotatedSessions.filter((s) => {
      if (!q) return true;
      const hay = `${s.resolvedStudentName} ${s.category_snapshot} ${s.notes}`.toLocaleLowerCase(
        "tr"
      );
      return hay.includes(q);
    });
  }, [payroll.annotatedSessions, search]);

  async function handleAddSession(e: FormEvent) {
    e.preventDefault();
    if (!studentId) {
      toast.error("Lütfen bir öğrenci seçin.");
      return;
    }
    if (isFormPeriodLocked) {
      toast.error("Seçtiğiniz tarihin ödeme dönemi kilitlenmiştir.");
      return;
    }
    if (isDuplicateDate) {
      toast.warning(
        `${selectedStudent?.full_name || "Bu öğrenci"} için ${formatDateTR(
          sessionDate
        )} tarihinde zaten bir Zoom görüşmeniz kayıtlı.`
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          student_id: studentId,
          session_date: sessionDate,
          session_time: sessionTime,
          notes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 409) {
          toast.warning(data.error);
        } else {
          toast.error(data.error || "Görüşme eklenemedi.");
        }
        return;
      }

      setSessions((prev) => [data.session, ...prev]);
      setNotes("");
      setSelectedPeriod(data.session.billing_period);
      toast.success(data.message || "Zoom görüşmesi kaydedildi.");
    } catch {
      toast.error("Görüşme eklenirken beklenmeyen bir hata oluştu.");
    } finally {
      setSubmitting(false);
    }
  }

  function openEditModal(session: ZoomSession) {
    setEditingSession(session);
    setEditDate(session.session_date);
    setEditTime(session.session_time || "");
    setEditNotes(session.notes || "");
  }

  async function handleEditSubmit(e: FormEvent) {
    e.preventDefault();
    if (!editingSession) return;

    const targetPeriod = getBillingPeriodForDate(editDate);
    if (lockedPeriods.has(targetPeriod)) {
      toast.error("Hedef tarihin ödeme dönemi kilitli olduğu için taşınamaz.");
      return;
    }

    setSavingEdit(true);
    try {
      const res = await fetch(`/api/sessions/${editingSession.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          session_date: editDate,
          session_time: editTime,
          notes: editNotes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 409) {
          toast.warning(data.error);
        } else {
          toast.error(data.error || "Görüşme güncellenemedi.");
        }
        return;
      }
      setSessions((prev) =>
        prev.map((s) => (s.id === editingSession.id ? data.session : s))
      );
      toast.success(data.message || "Görüşme kaydı güncellendi.");
      setEditingSession(null);
    } catch {
      toast.error("Güncelleme sırasında hata oluştu.");
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDeleteConfirm() {
    if (!deletingSession) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/sessions/${deletingSession.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Görüşme silinemedi.");
        return;
      }
      setSessions((prev) => prev.filter((s) => s.id !== deletingSession.id));
      toast.success(data.message || "Görüşme kaydı silindi.");
      setDeletingSession(null);
    } catch {
      toast.error("Silme işlemi sırasında hata oluştu.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#1B365D] tracking-tight">
          Görüşme Ekle &amp; Geçmişim
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Yaptığınız Zoom görüşmelerini hızlıca kaydedin ve dönem bazlı geçmişinizi
          takip edin.
        </p>
      </div>

      {/* Hızlı Zoom Görüşmesi Ekleme Kartı */}
      <section className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 shadow-xs">
        <div className="flex items-center gap-2.5 mb-4">
          <div className="h-9 w-9 rounded-xl bg-[#0F766E]/10 text-[#0F766E] flex items-center justify-center">
            <CalendarPlus className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-[#1B365D]">
              Hızlı Zoom Görüşmesi Ekle
            </h2>
            <p className="text-xs text-slate-500">
              Tarihe göre 15&apos;ten 15&apos;e ödeme dönemi otomatik belirlenir.
            </p>
          </div>
        </div>

        {students.length === 0 ? (
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-sm text-slate-600">
            Henüz size atanmış bir öğrenci bulunmadığı için görüşme ekleyemezsiniz.
          </div>
        ) : (
          <form onSubmit={handleAddSession} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Öğrencim
                </label>
                <select
                  required
                  value={studentId}
                  onChange={(e) => setStudentId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"
                >
                  {students.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.full_name} ({st.category} • {st.package_name})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Görüşme Tarihi
                </label>
                <input
                  type="date"
                  required
                  value={sessionDate}
                  onChange={(e) => setSessionDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Dönem:{" "}
                  <strong className="text-[#1B365D]">
                    {formatBillingPeriodLabel(formBillingPeriod, true)}
                  </strong>
                </p>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Görüşme Saati
                </label>
                <div className="relative">
                  <Clock className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="time"
                    value={sessionTime}
                    onChange={(e) => setSessionTime(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 pl-9 pr-3 py-2.5 text-sm"
                  />
                </div>
                <p className="text-[11px] text-slate-400 mt-1">
                  24 saat formatı (örn. 19:30)
                </p>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Kısa Not (İsteğe Bağlı)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Örn. Haftalık deneme analizi yapıldı"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                />
              </div>
            </div>

            {isFormPeriodLocked && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 p-3.5 text-xs text-rose-800 flex items-start gap-2">
                <Lock className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
                <span>
                  <strong>Dönem Kilitli:</strong>{" "}
                  {formatBillingPeriodLabel(formBillingPeriod)} dönemi yönetici
                  tarafından kapatıldığı için bu tarihe kayıt eklenemez.
                </span>
              </div>
            )}

            {isDuplicateDate && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-900 flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  <strong>Mükerrer Kayıt Uyarısı:</strong>{" "}
                  {selectedStudent?.full_name} için{" "}
                  <strong>{formatDateTR(sessionDate)}</strong> tarihinde zaten bir
                  Zoom görüşme kaydınız bulunuyor.
                </span>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submitting || isFormPeriodLocked || isDuplicateDate}
                className="inline-flex items-center gap-2 rounded-xl bg-[#0F766E] hover:bg-[#0c5f59] disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold px-5 py-2.5 shadow-sm transition cursor-pointer"
              >
                <CalendarPlus className="h-4 w-4" />
                {submitting ? "Kaydediliyor..." : "Görüşmeyi Kaydet"}
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Geçmiş Görüşmelerim Tablosu */}
      <section className="rounded-2xl bg-white border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-base font-bold text-[#1B365D]">
              Görüşme Geçmişim
            </h2>
            <LockStatusBadge isLocked={isSelectedPeriodLocked} />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <PeriodSelector
              value={selectedPeriod}
              options={selectablePeriods}
              onChange={setSelectedPeriod}
              lockedPeriods={lockedPeriods}
            />
            <div className="relative min-w-[200px]">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Öğrenci veya not ara..."
                className="w-full rounded-xl border border-slate-300 pl-9 pr-3 py-1.5 text-sm"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-5 py-3.5 font-semibold">Tarih &amp; Saat</th>
                <th className="px-4 py-3.5 font-semibold">Öğrenci</th>
                <th className="px-4 py-3.5 font-semibold">Kategori</th>
                <th className="px-4 py-3.5 font-semibold">Tür / Sınır</th>
                <th className="px-4 py-3.5 font-semibold text-right">Hakediş</th>
                <th className="px-4 py-3.5 font-semibold">Not</th>
                <th className="px-5 py-3.5 font-semibold text-right">İşlemler</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredHistory.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-6 py-12 text-center text-sm text-slate-500"
                  >
                    Bu dönem için kayıtlı görüşmeniz bulunmuyor.
                  </td>
                </tr>
              ) : (
                filteredHistory.map((s) => {
                  const rowLocked = lockedPeriods.has(s.billing_period);

                  return (
                    <tr key={s.id} className="hover:bg-slate-50/80 transition">
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <p className="font-semibold text-[#1B365D]">
                          {formatDateTR(s.session_date)}
                        </p>
                        {s.session_time && (
                          <p className="inline-flex items-center gap-1 text-xs text-slate-500 mt-0.5">
                            <Clock className="h-3 w-3 text-[#0F766E]" />
                            {s.session_time}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3.5 font-semibold text-slate-900 whitespace-nowrap">
                        {s.resolvedStudentName}
                      </td>
                      <td className="px-4 py-3.5">
                        <CategoryBadge category={s.category_snapshot} />
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <CarryoverBadge isCarryover={s.is_carryover} />
                          <span
                            className={
                              s.isWithinCap
                                ? "rounded-md bg-emerald-50 text-[#0F766E] px-1.5 py-0.5 text-[11px] font-semibold"
                                : "rounded-md bg-rose-50 text-rose-700 border border-rose-200 px-1.5 py-0.5 text-[11px] font-semibold"
                            }
                          >
                            {s.sessionIndexInGroup}/{s.effectiveCap}
                            {!s.isWithinCap ? " Sınır Üstü" : ""}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <span className="font-bold text-[#0F766E]">
                          {formatCurrencyTR(s.cappedAmount)}
                        </span>
                        {!s.isWithinCap && (
                          <span className="block text-[10px] text-slate-400">
                            (Ham: {formatCurrencyTR(s.uncappedAmount)})
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-500 max-w-[220px] truncate">
                        {s.notes || "—"}
                      </td>
                      <td className="px-5 py-3.5">
                        {rowLocked ? (
                          <div
                            className="flex justify-end text-slate-400"
                            title="Bu dönem kilitli olduğu için düzenlenemez"
                          >
                            <span className="inline-flex items-center gap-1 text-xs">
                              <Lock className="h-3.5 w-3.5" />
                              Kilitli
                            </span>
                          </div>
                        ) : (
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => openEditModal(s)}
                              title="Düzenle"
                              className="rounded-lg p-1.5 text-slate-500 hover:text-[#1B365D] hover:bg-slate-100 transition cursor-pointer"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeletingSession(s)}
                              title="Sil"
                              className="rounded-lg p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Düzenleme Modalı */}
      <Modal
        open={Boolean(editingSession)}
        onClose={() => setEditingSession(null)}
        title="Görüşme Kaydını Düzenle"
        description={
          editingSession
            ? editingSession.student?.full_name ||
              editingSession.student_name_snapshot
            : undefined
        }
      >
        <form onSubmit={handleEditSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Görüşme Tarihi
              </label>
              <input
                type="date"
                required
                value={editDate}
                onChange={(e) => setEditDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Görüşme Saati
              </label>
              <input
                type="time"
                value={editTime}
                onChange={(e) => setEditTime(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Not
            </label>
            <textarea
              rows={3}
              value={editNotes}
              onChange={(e) => setEditNotes(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm resize-none"
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setEditingSession(null)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Vazgeç
            </button>
            <button
              type="submit"
              disabled={savingEdit}
              className="rounded-xl bg-[#0F766E] hover:bg-[#0c5f59] disabled:opacity-50 px-4 py-2 text-sm font-semibold text-white cursor-pointer"
            >
              {savingEdit ? "Kaydediliyor..." : "Güncelle"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Silme Onay Modalı */}
      <ConfirmModal
        open={Boolean(deletingSession)}
        onClose={() => setDeletingSession(null)}
        onConfirm={handleDeleteConfirm}
        variant="danger"
        loading={deleting}
        title="Görüşme Kaydını Sil"
        message={
          deletingSession
            ? `${formatDateTR(
                deletingSession.session_date
              )} tarihli Zoom görüşmesini silmek istediğinize emin misiniz?`
            : ""
        }
        confirmLabel="Evet, Sil"
      />
    </div>
  );
}
