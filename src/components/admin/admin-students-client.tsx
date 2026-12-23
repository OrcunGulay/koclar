"use client";

import { useMemo, useState, type FormEvent } from "react";
import {
  ArrowLeftRight,
  History,
  Pencil,
  Phone,
  Plus,
  Search,
  Trash2,
  UserPlus,
} from "lucide-react";
import { toast } from "sonner";
import { CategoryBadge, StatusBadge } from "@/components/ui/badges";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { Modal } from "@/components/ui/modal";
import { formatBillingPeriodLabel } from "@/lib/billing-period";
import { formatDateTimeTR } from "@/lib/format";
import { computeStudentProgressMap } from "@/lib/payroll";
import {
  DEFAULT_CATEGORIES,
  STUDENT_STATUSES,
  type Category,
  type PricingRule,
  type Profile,
  type Student,
  type StudentStatus,
  type StudentTransfer,
  type ZoomSession,
} from "@/types/database";

interface AdminStudentsClientProps {
  initialStudents: Student[];
  coaches: Profile[];
  pricingRules: PricingRule[];
  currentPeriod: string;
  currentPeriodSessions: ZoomSession[];
}

export function AdminStudentsClient({
  initialStudents,
  coaches,
  pricingRules,
  currentPeriod,
  currentPeriodSessions,
}: AdminStudentsClientProps) {
  const [students, setStudents] = useState<Student[]>(initialStudents);
  const [search, setSearch] = useState("");
  const [coachFilter, setCoachFilter] = useState("ALL");
  const [categoryFilter, setCategoryFilter] = useState<Category | "ALL">("ALL");
  const [statusFilter, setStatusFilter] = useState<StudentStatus | "ALL">("ALL");

  const availableCategories = useMemo(() => {
    const list = pricingRules.map((r) => r.category);
    const merged = Array.from(
      new Set(list.length > 0 ? list : [...DEFAULT_CATEGORIES])
    );
    return merged.sort((a, b) => a.localeCompare(b, "tr"));
  }, [pricingRules]);

  // Yeni öğrenci / düzenleme modalı
  const [formOpen, setFormOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [category, setCategory] = useState<Category>(availableCategories[0] || "DUS");
  const [packageName, setPackageName] = useState("");
  const [assignedCoachId, setAssignedCoachId] = useState(
    coaches.find((c) => c.is_active)?.id ?? coaches[0]?.id ?? ""
  );
  const [status, setStatus] = useState<StudentStatus>("Aktif");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Koç Aktar modalı
  const [transferStudent, setTransferStudent] = useState<Student | null>(null);
  const [toCoachId, setToCoachId] = useState("");
  const [transferNote, setTransferNote] = useState("");
  const [transferHistory, setTransferHistory] = useState<StudentTransfer[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [transferring, setTransferring] = useState(false);

  // Silme onay modalı
  const [deletingStudent, setDeletingStudent] = useState<Student | null>(null);
  const [deleting, setDeleting] = useState(false);

  const activeCoaches = useMemo(
    () => coaches.filter((c) => c.is_active),
    [coaches]
  );

  const progressMap = useMemo(
    () =>
      computeStudentProgressMap(
        students,
        currentPeriodSessions,
        currentPeriod,
        pricingRules
      ),
    [students, currentPeriodSessions, currentPeriod, pricingRules]
  );

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLocaleLowerCase("tr");
    return students.filter((st) => {
      if (coachFilter !== "ALL" && st.assigned_coach_id !== coachFilter) return false;
      if (categoryFilter !== "ALL" && st.category !== categoryFilter) return false;
      if (statusFilter !== "ALL" && st.status !== statusFilter) return false;
      if (q) {
        const hay =
          `${st.full_name} ${st.phone ?? ""} ${st.package_name} ${st.notes} ${st.coach?.full_name ?? ""}`.toLocaleLowerCase(
            "tr"
          );
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [students, search, coachFilter, categoryFilter, statusFilter]);

  function openCreateModal() {
    setEditingStudent(null);
    setFullName("");
    setPhone("");
    setCategory(availableCategories[0] || "DUS");
    setPackageName("");
    setAssignedCoachId(activeCoaches[0]?.id ?? coaches[0]?.id ?? "");
    setStatus("Aktif");
    setNotes("");
    setFormOpen(true);
  }

  function openEditModal(student: Student) {
    setEditingStudent(student);
    setFullName(student.full_name);
    setPhone(student.phone || "");
    setCategory(student.category);
    setPackageName(student.package_name);
    setAssignedCoachId(student.assigned_coach_id);
    setStatus(student.status);
    setNotes(student.notes || "");
    setFormOpen(true);
  }

  async function handleSaveStudent(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (editingStudent) {
        const res = await fetch(`/api/admin/students/${editingStudent.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            full_name: fullName,
            phone,
            category,
            package_name: packageName,
            status,
            notes,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          toast.error(data.error || "Öğrenci güncellenemedi.");
          return;
        }
        setStudents((prev) =>
          prev.map((s) => (s.id === editingStudent.id ? data.student : s))
        );
        toast.success(data.message || "Öğrenci güncellendi.");
        setFormOpen(false);
      } else {
        const res = await fetch("/api/admin/students", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            full_name: fullName,
            phone,
            assigned_coach_id: assignedCoachId,
            category,
            package_name: packageName,
            status,
            notes,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          toast.error(data.error || "Öğrenci eklenemedi.");
          return;
        }
        setStudents((prev) => [data.student, ...prev]);
        toast.success(data.message || "Öğrenci kaydedildi.");
        setFormOpen(false);
      }
    } catch {
      toast.error("Sunucuyla iletişim kurulurken hata oluştu.");
    } finally {
      setSubmitting(false);
    }
  }

  async function openTransferModal(student: Student) {
    setTransferStudent(student);
    const candidates = activeCoaches.filter((c) => c.id !== student.assigned_coach_id);
    setToCoachId(candidates[0]?.id ?? "");
    setTransferNote("");
    setTransferHistory([]);
    setLoadingHistory(true);
    try {
      const res = await fetch(`/api/admin/students/${student.id}/transfer`);
      const data = await res.json();
      if (res.ok) {
        setTransferHistory(data.transfers ?? []);
      }
    } catch {
      // Geçmiş yüklenemese de aktarım yapılabilir
    } finally {
      setLoadingHistory(false);
    }
  }

  async function handleTransferSubmit(e: FormEvent) {
    e.preventDefault();
    if (!transferStudent || !toCoachId) {
      toast.error("Lütfen hedef koçu seçiniz.");
      return;
    }

    setTransferring(true);
    try {
      const res = await fetch(`/api/admin/students/${transferStudent.id}/transfer`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          to_coach_id: toCoachId,
          note: transferNote,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Koç aktarımı yapılamadı.");
        return;
      }

      if (data.student) {
        setStudents((prev) =>
          prev.map((s) => (s.id === transferStudent.id ? data.student : s))
        );
      }
      toast.success(
        data.message ||
          "Öğrenci yeni koça aktarıldı. Geçmiş görüşmeler eski koçta korundu."
      );
      setTransferStudent(null);
    } catch {
      toast.error("Aktarım sırasında beklenmeyen bir hata oluştu.");
    } finally {
      setTransferring(false);
    }
  }

  async function handleDeleteConfirm() {
    if (!deletingStudent) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/admin/students/${deletingStudent.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Öğrenci silinemedi.");
        return;
      }
      setStudents((prev) => prev.filter((s) => s.id !== deletingStudent.id));
      toast.success(data.message || "Öğrenci silindi.");
      setDeletingStudent(null);
    } catch {
      toast.error("Silme işlemi sırasında hata oluştu.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Başlık */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#1B365D] tracking-tight">
            Öğrenciler &amp; Kayıt Yönetimi
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Toplam {students.length} öğrenci • {filteredStudents.length} sonuç
            gösteriliyor ({formatBillingPeriodLabel(currentPeriod, true)})
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          disabled={coaches.length === 0}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#1B365D] hover:bg-[#152b4a] disabled:opacity-50 text-white text-sm font-semibold px-4 py-2.5 shadow-sm transition cursor-pointer shrink-0"
        >
          <Plus className="h-4 w-4" />
          Yeni Öğrenci Ekle
        </button>
      </div>

      {/* Filtreler */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Öğrenci, telefon, paket veya not ara..."
            className="w-full rounded-xl border border-slate-300 pl-9 pr-3 py-2 text-sm"
          />
        </div>

        <select
          aria-label="Koç filtresi"
          value={coachFilter}
          onChange={(e) => setCoachFilter(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
        >
          <option value="ALL">Tüm Koçlar</option>
          {coaches.map((c) => (
            <option key={c.id} value={c.id}>
              {c.full_name} {!c.is_active ? "(Pasif)" : ""}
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
          aria-label="Durum filtresi"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as StudentStatus | "ALL")}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
        >
          <option value="ALL">Tüm Durumlar</option>
          {STUDENT_STATUSES.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>
      </div>

      {/* Öğrenci Tablosu */}
      <div className="rounded-2xl bg-white border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-5 py-3.5 font-semibold">Öğrenci</th>
                <th className="px-4 py-3.5 font-semibold">Kategori &amp; Paket</th>
                <th className="px-4 py-3.5 font-semibold">Atanmış Koç</th>
                <th className="px-4 py-3.5 font-semibold">Bu Dönem Zoom</th>
                <th className="px-4 py-3.5 font-semibold">Durum</th>
                <th className="px-5 py-3.5 font-semibold text-right">İşlemler</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredStudents.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-6 py-12 text-center text-sm text-slate-500"
                  >
                    Filtrelere uygun öğrenci kaydı bulunamadı.
                  </td>
                </tr>
              ) : (
                filteredStudents.map((st) => {
                  const prog = progressMap.get(st.id);
                  const zoomCount = prog?.currentPeriodZooms ?? 0;
                  const cap = prog?.cap ?? 4;
                  const pct = Math.min(100, Math.round((zoomCount / cap) * 100));

                  return (
                    <tr key={st.id} className="hover:bg-slate-50/80 transition">
                      <td className="px-5 py-3.5">
                        <p className="font-semibold text-[#1B365D]">{st.full_name}</p>
                        {st.phone && (
                          <a
                            href={`tel:${st.phone.replace(/\s+/g, "")}`}
                            className="inline-flex items-center gap-1 text-xs font-medium text-[#0F766E] hover:underline mt-0.5"
                          >
                            <Phone className="h-3 w-3" />
                            {st.phone}
                          </a>
                        )}
                        {st.notes && (
                          <p className="text-xs text-slate-500 truncate max-w-[240px] mt-0.5">
                            {st.notes}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <CategoryBadge category={st.category} />
                          <span className="text-xs font-medium text-slate-700">
                            {st.package_name}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-medium text-slate-800">
                          {st.coach?.full_name || "Atanmamış"}
                        </p>
                        {st.coach?.specialty && (
                          <p className="text-[11px] text-slate-400">
                            {st.coach.specialty}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="w-32">
                          <div className="flex items-center justify-between text-xs mb-1">
                            <span className="font-semibold text-slate-700">
                              {zoomCount} / {cap} Zoom
                            </span>
                            {zoomCount > cap && (
                              <span className="text-[10px] font-bold text-amber-700">
                                +{zoomCount - cap}
                              </span>
                            )}
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all"
                              style={{
                                width: `${pct}%`,
                                backgroundColor:
                                  zoomCount > cap
                                    ? "#D97706"
                                    : zoomCount === cap
                                    ? "#1B365D"
                                    : "#0F766E",
                              }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge status={st.status} />
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openTransferModal(st)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#0F766E]/30 bg-[#0F766E]/5 hover:bg-[#0F766E]/10 text-[#0F766E] px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer"
                            title="Öğrenciyi başka koça aktar"
                          >
                            <ArrowLeftRight className="h-3.5 w-3.5" />
                            Koç Aktar
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(st)}
                            aria-label={`${st.full_name} düzenle`}
                            className="rounded-lg p-1.5 text-slate-500 hover:text-[#1B365D] hover:bg-slate-100 transition cursor-pointer"
                            title="Düzenle"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingStudent(st)}
                            aria-label={`${st.full_name} sil`}
                            className="rounded-lg p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                            title="Sil"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Yeni Öğrenci / Düzenle Modalı */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingStudent ? "Öğrenci Bilgilerini Düzenle" : "Yeni Öğrenci Kaydı"}
        description={
          editingStudent
            ? "Koç değişikliği yapmak için satırdaki 'Koç Aktar' butonunu kullanın."
            : "Öğrenciyi bir koça atayarak takip sürecini başlatın."
        }
      >
        <form onSubmit={handleSaveStudent} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Ad Soyad
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Örn. Ahmet Kaya"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Telefon Numarası
              </label>
              <div className="relative">
                <Phone className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="05XX XXX XX XX"
                  maxLength={30}
                  className="w-full rounded-xl border border-slate-300 pl-9 pr-3 py-2 text-sm"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Kategori
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {!availableCategories.includes(category) && (
                  <option value={category}>{category}</option>
                )}
                {availableCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Durum
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as StudentStatus)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {STUDENT_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Paket Adı
            </label>
            <input
              type="text"
              required
              minLength={2}
              value={packageName}
              onChange={(e) => setPackageName(e.target.value)}
              placeholder="Örn. DUS 6 AY, KOMİTE 3 AY, YKS 1 YIL"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>

          {!editingStudent && (
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Atanacak Koç
              </label>
              <select
                required
                value={assignedCoachId}
                onChange={(e) => setAssignedCoachId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {activeCoaches.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.full_name} ({c.specialty || "Koç"})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Notlar
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Öğrenci hedefleri, özel notlar..."
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm resize-none"
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Vazgeç
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-xl bg-[#1B365D] hover:bg-[#152b4a] disabled:opacity-60 px-4 py-2 text-sm font-semibold text-white cursor-pointer"
            >
              <UserPlus className="h-4 w-4" />
              {submitting
                ? "Kaydediliyor..."
                : editingStudent
                ? "Değişiklikleri Kaydet"
                : "Öğrenciyi Kaydet"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Koç Aktar Modalı */}
      <Modal
        open={Boolean(transferStudent)}
        onClose={() => setTransferStudent(null)}
        title="Öğrenciyi Başka Koça Aktar"
        description={
          transferStudent
            ? `${transferStudent.full_name} • Mevcut Koç: ${
                transferStudent.coach?.full_name || "-"
              }`
            : undefined
        }
      >
        {transferStudent && (
          <div className="space-y-5">
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3.5 text-xs text-emerald-900 leading-relaxed">
              <strong>Hakediş Koruması:</strong> Aktarım sonrası{" "}
              <strong>{transferStudent.coach?.full_name}</strong> ile daha önce
              yapılmış tüm görüşmeler eski koçun hakedişinde kalır. Yeni eklenecek
              görüşmeler seçilen yeni koça yazılır.
            </div>

            <form onSubmit={handleTransferSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Yeni Koç
                </label>
                <select
                  required
                  value={toCoachId}
                  onChange={(e) => setToCoachId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="" disabled>
                    Hedef koçu seçin...
                  </option>
                  {activeCoaches
                    .filter((c) => c.id !== transferStudent.assigned_coach_id)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.full_name} ({c.specialty || "Koç"})
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Aktarım Notu (İsteğe Bağlı)
                </label>
                <textarea
                  rows={2}
                  value={transferNote}
                  onChange={(e) => setTransferNote(e.target.value)}
                  placeholder="Örn. Öğrenci talebi veya branş uyumu nedeniyle aktarıldı."
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setTransferStudent(null)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Vazgeç
                </button>
                <button
                  type="submit"
                  disabled={transferring || !toCoachId}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#0F766E] hover:bg-[#0c5f59] disabled:opacity-50 px-4 py-2 text-sm font-semibold text-white cursor-pointer"
                >
                  <ArrowLeftRight className="h-4 w-4" />
                  {transferring ? "Aktarılıyor..." : "Aktarımı Onayla"}
                </button>
              </div>
            </form>

            {/* Aktarım Geçmişi */}
            <div className="pt-4 border-t border-slate-100">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 mb-2.5">
                <History className="h-3.5 w-3.5" />
                Aktarım Geçmişi
              </div>
              {loadingHistory ? (
                <p className="text-xs text-slate-400">Geçmiş yükleniyor...</p>
              ) : transferHistory.length === 0 ? (
                <p className="text-xs text-slate-400">
                  Bu öğrenci için önceki aktarım kaydı bulunmuyor.
                </p>
              ) : (
                <ul className="space-y-2 max-h-40 overflow-y-auto">
                  {transferHistory.map((tr) => (
                    <li
                      key={tr.id}
                      className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-xs"
                    >
                      <p className="font-medium text-slate-800">
                        {tr.from_coach?.full_name || "Önceki Koç"} →{" "}
                        <span className="text-[#0F766E]">
                          {tr.to_coach?.full_name || "Yeni Koç"}
                        </span>
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {formatDateTimeTR(tr.transferred_at)}
                        {tr.note ? ` • ${tr.note}` : ""}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Silme Onay Modalı */}
      <ConfirmModal
        open={Boolean(deletingStudent)}
        onClose={() => setDeletingStudent(null)}
        onConfirm={handleDeleteConfirm}
        variant="danger"
        loading={deleting}
        title="Öğrenci Kaydını Sil"
        message={
          deletingStudent
            ? `${deletingStudent.full_name} adlı öğrenciyi kalıcı olarak silmek istiyor musunuz? Geçmiş görüşme kaydı varsa sistem silmeye izin vermeyecektir.`
            : ""
        }
        confirmLabel="Evet, Sil"
      />
    </div>
  );
}
