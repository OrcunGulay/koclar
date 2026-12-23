"use client";

import { useMemo, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  Clock,
  History,
  Lock,
  LockOpen,
  Pencil,
  Plus,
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
import {
  DEFAULT_CATEGORIES,
  type Category,
  type PayrollLock,
  type PricingRule,
  type Profile,
  type Student,
  type ZoomSession,
} from "@/types/database";

interface AdminSessionsClientProps {
  initialPeriod: string;
  initialSessions: ZoomSession[];
  coaches: Profile[];
  students: Student[];
  pricingRules: PricingRule[];
  initialLocks: PayrollLock[];
}

export function AdminSessionsClient({
  initialPeriod,
  initialSessions,
  coaches,
  students,
  pricingRules,
  initialLocks,
}: AdminSessionsClientProps) {
  const [selectedPeriod, setSelectedPeriod] = useState(initialPeriod);
  const [sessions, setSessions] = useState<ZoomSession[]>(initialSessions);
  const [locks, setLocks] = useState<PayrollLock[]>(initialLocks);

  // Filtreler
  const [coachFilter, setCoachFilter] = useState("ALL");
  const [categoryFilter, setCategoryFilter] = useState<Category | "ALL">("ALL");
  const [carryoverFilter, setCarryoverFilter] = useState<
    "ALL" | "CURRENT" | "CARRYOVER"
  >("ALL");
  const [search, setSearch] = useState("");

  // Dönem kilitleme onay modalı
  const [lockConfirmOpen, setLockConfirmOpen] = useState(false);
  const [togglingLock, setTogglingLock] = useState(false);

  // Yeni görüşme / devir ekleme modalı
  const [addOpen, setAddOpen] = useState(false);
  const [addStudentId, setAddStudentId] = useState(students[0]?.id ?? "");
  const [addCoachId, setAddCoachId] = useState(
    students[0]?.assigned_coach_id ?? coaches[0]?.id ?? ""
  );
  const [addDate, setAddDate] = useState(getTodayISODate());
  const [addTime, setAddTime] = useState("19:00");
  const [addIsCarryover, setAddIsCarryover] = useState(false);
  const [addTargetPeriod, setAddTargetPeriod] = useState(initialPeriod);
  const [addNotes, setAddNotes] = useState("");
  const [adding, setAdding] = useState(false);

  // Düzenleme modalı
  const [editingSession, setEditingSession] = useState<ZoomSession | null>(null);
  const [editDate, setEditDate] = useState("");
  const [editTime, setEditTime] = useState("");
  const [editPeriod, setEditPeriod] = useState("");
  const [editCarryover, setEditCarryover] = useState(false);
  const [editPrice, setEditPrice] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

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

  // Silme onay modalı
  const [deletingSession, setDeletingSession] = useState<ZoomSession | null>(null);
  const [deleting, setDeleting] = useState(false);

  const lockedPeriods = useMemo(
    () => new Set(locks.filter((l) => l.is_locked).map((l) => l.billing_period)),
    [locks]
  );

  const isPeriodLocked = lockedPeriods.has(selectedPeriod);

  const selectablePeriods = useMemo(() => {
    const extra = [
      ...sessions.map((s) => s.billing_period),
      ...locks.map((l) => l.billing_period),
    ];
    return getSelectableBillingPeriods(new Date(), extra);
  }, [sessions, locks]);

  // Sınır bilgisiyle zenginleştirilmiş dönem görüşmeleri
  const payrollResult = useMemo(
    () =>
      calculatePayroll({
        billingPeriod: selectedPeriod,
        sessions,
        coaches,
        students,
        pricingRules,
        applyZoomCap: true,
      }),
    [selectedPeriod, sessions, coaches, students, pricingRules]
  );

  const filteredSessions = useMemo(() => {
    const q = search.trim().toLocaleLowerCase("tr");
    return payrollResult.annotatedSessions.filter((s) => {
      if (coachFilter !== "ALL" && s.coach_id !== coachFilter) return false;
      if (categoryFilter !== "ALL" && s.category_snapshot !== categoryFilter)
        return false;
      if (carryoverFilter === "CURRENT" && s.is_carryover) return false;
      if (carryoverFilter === "CARRYOVER" && !s.is_carryover) return false;
      if (q) {
        const hay =
          `${s.resolvedStudentName} ${s.resolvedCoachName} ${s.notes}`.toLocaleLowerCase(
            "tr"
          );
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    payrollResult.annotatedSessions,
    coachFilter,
    categoryFilter,
    carryoverFilter,
    search,
  ]);

  // Ekleme formunda mükerrer kayıt ön kontrolü
  const addDuplicateWarning = useMemo(() => {
    if (!addCoachId || !addStudentId || !addDate) return false;
    return sessions.some(
      (s) =>
        s.coach_id === addCoachId &&
        s.student_id === addStudentId &&
        s.session_date === addDate
    );
  }, [sessions, addCoachId, addStudentId, addDate]);

  async function handleToggleLock() {
    setTogglingLock(true);
    const nextLocked = !isPeriodLocked;
    try {
      const res = await fetch("/api/admin/payroll-locks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          billing_period: selectedPeriod,
          is_locked: nextLocked,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Dönem kilidi güncellenemedi.");
        return;
      }
      setLocks((prev) => {
        const exists = prev.some((l) => l.billing_period === selectedPeriod);
        if (exists) {
          return prev.map((l) =>
            l.billing_period === selectedPeriod ? data.lock : l
          );
        }
        return [data.lock, ...prev];
      });
      toast.success(data.message);
      setLockConfirmOpen(false);
    } catch {
      toast.error("Sunucu hatası oluştu.");
    } finally {
      setTogglingLock(false);
    }
  }

  function openAddModal() {
    const firstSt = students[0];
    setAddStudentId(firstSt?.id ?? "");
    setAddCoachId(firstSt?.assigned_coach_id ?? coaches[0]?.id ?? "");
    setAddDate(getTodayISODate());
    setAddTime("19:00");
    setAddIsCarryover(false);
    setAddTargetPeriod(selectedPeriod);
    setAddNotes("");
    setAddOpen(true);
  }

  async function handleAddSubmit(e: FormEvent) {
    e.preventDefault();
    if (addDuplicateWarning) {
      toast.warning(
        `Bu koç ve öğrenci için ${formatDateTR(
          addDate
        )} tarihinde zaten bir görüşme kaydı mevcut.`
      );
      return;
    }

    setAdding(true);
    try {
      const targetPeriod = addIsCarryover
        ? addTargetPeriod
        : getBillingPeriodForDate(addDate);

      const res = await fetch("/api/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          student_id: addStudentId,
          coach_id: addCoachId,
          session_date: addDate,
          session_time: addTime,
          is_carryover: addIsCarryover,
          billing_period: targetPeriod,
          notes: addNotes,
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
      toast.success(data.message || "Görüşme eklendi.");
      setAddOpen(false);
    } catch {
      toast.error("Görüşme eklenirken bir hata oluştu.");
    } finally {
      setAdding(false);
    }
  }

  function openEditModal(session: ZoomSession) {
    setEditingSession(session);
    setEditDate(session.session_date);
    setEditTime(session.session_time || "");
    setEditPeriod(session.billing_period);
    setEditCarryover(session.is_carryover);
    setEditPrice(String(session.unit_price_snapshot));
    setEditNotes(session.notes || "");
  }

  async function handleEditSubmit(e: FormEvent) {
    e.preventDefault();
    if (!editingSession) return;

    setSavingEdit(true);
    try {
      const res = await fetch(`/api/sessions/${editingSession.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          session_date: editDate,
          session_time: editTime,
          billing_period: editPeriod,
          is_carryover: editCarryover,
          unit_price_snapshot: Number(editPrice),
          notes: editNotes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 409) {
          toast.warning(data.error);
        } else {
          toast.error(data.error || "Kayıt güncellenemedi.");
        }
        return;
      }
      setSessions((prev) =>
        prev.map((s) => (s.id === editingSession.id ? data.session : s))
      );
      toast.success(data.message || "Görüşme güncellendi.");
      setEditingSession(null);
    } catch {
      toast.error("Güncelleme sırasında hata oluştu.");
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleQuickToggleCarryover(session: ZoomSession) {
    try {
      const res = await fetch(`/api/sessions/${session.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          is_carryover: !session.is_carryover,
          billing_period: session.billing_period,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Devir durumu değiştirilemedi.");
        return;
      }
      setSessions((prev) =>
        prev.map((s) => (s.id === session.id ? data.session : s))
      );
      toast.success(
        data.session.is_carryover
          ? "Kayıt 'Önceki Ay Devir' olarak işaretlendi."
          : "Kayıt mevcut dönem görüşmesi olarak güncellendi."
      );
    } catch {
      toast.error("İşlem sırasında hata oluştu.");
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
      toast.error("Silme sırasında hata oluştu.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Üst Başlık ve Dönem Kilidi Aksiyonu */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold text-[#1B365D] tracking-tight">
              Tüm Görüşmeler (İşleyiş)
            </h1>
            <LockStatusBadge isLocked={isPeriodLocked} />
          </div>
          <p className="text-sm text-slate-500 mt-1">
            {formatBillingPeriodLabel(selectedPeriod)} • {filteredSessions.length}{" "}
            görüşme listeleniyor
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setLockConfirmOpen(true)}
            className={
              isPeriodLocked
                ? "inline-flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-[#0F766E] text-sm font-semibold px-3.5 py-2.5 transition cursor-pointer"
                : "inline-flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-sm font-semibold px-3.5 py-2.5 transition cursor-pointer"
            }
          >
            {isPeriodLocked ? (
              <>
                <LockOpen className="h-4 w-4" />
                Dönem Kilidini Aç
              </>
            ) : (
              <>
                <Lock className="h-4 w-4" />
                Dönemi Kilitle
              </>
            )}
          </button>

          <button
            type="button"
            onClick={openAddModal}
            disabled={students.length === 0}
            className="inline-flex items-center gap-2 rounded-xl bg-[#1B365D] hover:bg-[#152b4a] disabled:opacity-50 text-white text-sm font-semibold px-4 py-2.5 shadow-sm transition cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Görüşme / Devir Ekle
          </button>
        </div>
      </div>

      {/* Dönem ve Filtre Çubuğu */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <PeriodSelector
            value={selectedPeriod}
            options={selectablePeriods}
            onChange={setSelectedPeriod}
            lockedPeriods={lockedPeriods}
          />
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Öğrenci, koç veya not ara..."
              className="w-full rounded-xl border border-slate-300 pl-9 pr-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <select
            aria-label="Koç filtresi"
            value={coachFilter}
            onChange={(e) => setCoachFilter(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
          >
            <option value="ALL">Tüm Koçlar</option>
            {coaches.map((c) => (
              <option key={c.id} value={c.id}>
                {c.full_name}
              </option>
            ))}
          </select>

          <select
            aria-label="Kategori filtresi"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as Category | "ALL")}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
          >
            <option value="ALL">Tüm Kategoriler</option>
            {availableCategories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <select
            aria-label="Kayıt türü filtresi"
            value={carryoverFilter}
            onChange={(e) =>
              setCarryoverFilter(e.target.value as "ALL" | "CURRENT" | "CARRYOVER")
            }
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
          >
            <option value="ALL">Tüm Kayıt Türleri</option>
            <option value="CURRENT">Yalnızca Bu Dönem</option>
            <option value="CARRYOVER">Yalnızca Önceki Ay Devir</option>
          </select>
        </div>
      </div>

      {/* Görüşme Tablosu */}
      <div className="rounded-2xl bg-white border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-5 py-3.5 font-semibold">Tarih &amp; Saat</th>
                <th className="px-4 py-3.5 font-semibold">Koç</th>
                <th className="px-4 py-3.5 font-semibold">Öğrenci</th>
                <th className="px-4 py-3.5 font-semibold">Kategori</th>
                <th className="px-4 py-3.5 font-semibold">Tür / Sınır</th>
                <th className="px-4 py-3.5 font-semibold text-right">Birim Ücret</th>
                <th className="px-4 py-3.5 font-semibold">Not</th>
                <th className="px-5 py-3.5 font-semibold text-right">İşlemler</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredSessions.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-6 py-12 text-center text-sm text-slate-500"
                  >
                    Bu dönem ve filtre için Zoom görüşmesi bulunamadı.
                  </td>
                </tr>
              ) : (
                filteredSessions.map((s) => (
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
                    <td className="px-4 py-3.5 text-slate-700 font-medium whitespace-nowrap">
                      {s.resolvedCoachName}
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
                    <td className="px-4 py-3.5 text-right font-semibold text-slate-800 whitespace-nowrap">
                      {formatCurrencyTR(Number(s.unit_price_snapshot))}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-500 max-w-[220px] truncate">
                      {s.notes || "—"}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => handleQuickToggleCarryover(s)}
                          title={
                            s.is_carryover
                              ? "Normal dönem kaydına çevir"
                              : "Önceki ay devir alacağı olarak işaretle"
                          }
                          className="rounded-lg p-1.5 text-amber-600 hover:bg-amber-50 transition cursor-pointer"
                        >
                          <History className="h-4 w-4" />
                        </button>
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
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Görüşme / Devir Ekleme Modalı */}
      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Yeni Görüşme veya Devir Alacağı Ekle"
        description="Önceki dönemden ödenmemiş görüşmeleri 'Önceki Ay Devir' olarak mevcut ödeme dönemine ekleyebilirsiniz."
      >
        <form onSubmit={handleAddSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Öğrenci
            </label>
            <select
              required
              value={addStudentId}
              onChange={(e) => {
                const stId = e.target.value;
                setAddStudentId(stId);
                const found = students.find((s) => s.id === stId);
                if (found) setAddCoachId(found.assigned_coach_id);
              }}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {students.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.full_name} ({st.category} • {st.coach?.full_name || "Koçsuz"})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Koç
              </label>
              <select
                required
                value={addCoachId}
                onChange={(e) => setAddCoachId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {coaches.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.full_name}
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
                value={addDate}
                onChange={(e) => setAddDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Görüşme Saati
              </label>
              <input
                type="time"
                value={addTime}
                onChange={(e) => setAddTime(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <label className="flex items-start gap-2.5 rounded-xl bg-amber-50 border border-amber-200 p-3 cursor-pointer">
            <input
              type="checkbox"
              checked={addIsCarryover}
              onChange={(e) => setAddIsCarryover(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-[#0F766E]"
            />
            <span className="text-xs text-amber-900 leading-relaxed">
              <strong>Önceki Ay Devir / Ek Alacak Kaydı:</strong> İşaretlenirse bu
              görüşme seçilen ödeme döneminin toplam Zoom ve hakedişine eklenir ancak{" "}
              <em>Bu Dönem Aktif Öğrenci Sayısına</em> dahil edilmez.
            </span>
          </label>

          {addIsCarryover ? (
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Ödeneceği Dönem
              </label>
              <select
                value={addTargetPeriod}
                onChange={(e) => setAddTargetPeriod(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {selectablePeriods.map((p) => (
                  <option key={p} value={p}>
                    {formatBillingPeriodLabel(p)}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <p className="text-xs text-slate-500">
              Otomatik ödeme dönemi:{" "}
              <strong className="text-[#1B365D]">
                {formatBillingPeriodLabel(getBillingPeriodForDate(addDate))}
              </strong>
            </p>
          )}

          {addDuplicateWarning && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800 flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
              <span>
                Mükerrer kayıt uyarısı: Seçilen koç ve öğrenci için{" "}
                <strong>{formatDateTR(addDate)}</strong> tarihinde zaten bir kayıt
                mevcut.
              </span>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Görüşme Notu
            </label>
            <textarea
              rows={2}
              value={addNotes}
              onChange={(e) => setAddNotes(e.target.value)}
              placeholder="Görüşme özeti veya devir açıklaması..."
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm resize-none"
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setAddOpen(false)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Vazgeç
            </button>
            <button
              type="submit"
              disabled={adding || addDuplicateWarning}
              className="rounded-xl bg-[#1B365D] hover:bg-[#152b4a] disabled:opacity-50 px-4 py-2 text-sm font-semibold text-white cursor-pointer"
            >
              {adding ? "Kaydediliyor..." : "Görüşmeyi Kaydet"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Görüşme Düzenleme Modalı */}
      <Modal
        open={Boolean(editingSession)}
        onClose={() => setEditingSession(null)}
        title="Görüşme Kaydını Düzenle"
        description={
          editingSession
            ? `${
                editingSession.student?.full_name ||
                editingSession.student_name_snapshot
              } • ${editingSession.coach?.full_name || ""}`
            : undefined
        }
      >
        <form onSubmit={handleEditSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Görüşme Tarihi
              </label>
              <input
                type="date"
                required
                value={editDate}
                onChange={(e) => {
                  setEditDate(e.target.value);
                  if (!editCarryover) {
                    setEditPeriod(getBillingPeriodForDate(e.target.value));
                  }
                }}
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

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Birim Ücret (TL)
              </label>
              <input
                type="number"
                min={0}
                step="10"
                required
                value={editPrice}
                onChange={(e) => setEditPrice(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Ödeme Dönemi
            </label>
            <select
              value={editPeriod}
              onChange={(e) => setEditPeriod(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {selectablePeriods.map((p) => (
                <option key={p} value={p}>
                  {formatBillingPeriodLabel(p)}
                </option>
              ))}
            </select>
          </div>

          <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={editCarryover}
              onChange={(e) => setEditCarryover(e.target.checked)}
              className="h-4 w-4 accent-[#0F766E]"
            />
            <span>Önceki ay devir alacağı olarak işaretle</span>
          </label>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Not
            </label>
            <textarea
              rows={2}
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

      {/* Dönem Kilitleme Onay Modalı */}
      <ConfirmModal
        open={lockConfirmOpen}
        onClose={() => setLockConfirmOpen(false)}
        onConfirm={handleToggleLock}
        variant={isPeriodLocked ? "primary" : "warning"}
        loading={togglingLock}
        title={isPeriodLocked ? "Dönem Kilidini Aç" : "Ödeme Dönemini Kilitle"}
        message={
          isPeriodLocked
            ? `${formatBillingPeriodLabel(
                selectedPeriod
              )} döneminin kilidini açmak istiyor musunuz? Koçlar bu döneme tekrar kayıt ekleyip düzenleyebilecektir.`
            : `${formatBillingPeriodLabel(
                selectedPeriod
              )} dönemini kilitlemek istiyor musunuz? Kilitlenen dönemlerde koçlar geriye dönük ekleme, düzenleme veya silme yapamaz.`
        }
        confirmLabel={isPeriodLocked ? "Kilidi Aç" : "Dönemi Kilitle"}
      />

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
            ? `${formatDateTR(deletingSession.session_date)} tarihli Zoom görüşme kaydını silmek istiyor musunuz? Bu işlem hakediş hesaplamasını doğrudan etkileyecektir.`
            : ""
        }
        confirmLabel="Evet, Sil"
      />
    </div>
  );
}
