"use client";

import { useMemo, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  KeyRound,
  Mail,
  Pencil,
  Plus,
  Power,
  Save,
  SlidersHorizontal,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { ActiveBadge, CategoryBadge } from "@/components/ui/badges";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { Modal } from "@/components/ui/modal";
import { formatCurrencyTR, formatDateTR } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  DEFAULT_CATEGORIES,
  DEFAULT_SPECIALTIES,
  type Category,
  type PricingRule,
  type Profile,
  type Specialty,
  type Student,
} from "@/types/database";

interface AdminSettingsClientProps {
  initialCoaches: Profile[];
  initialRules: PricingRule[];
  students: Pick<Student, "id" | "assigned_coach_id" | "status">[];
  isServiceRoleConfigured: boolean;
}

interface RuleDraft {
  category: Category;
  unit_price: string;
  monthly_zoom_cap: string;
}

export function AdminSettingsClient({
  initialCoaches,
  initialRules,
  students,
  isServiceRoleConfigured,
}: AdminSettingsClientProps) {
  const [coaches, setCoaches] = useState<Profile[]>(initialCoaches);

  // Dinamik kategori / ücretlendirme kuralları state'i
  const [rulesList, setRulesList] = useState<RuleDraft[]>(() => {
    if (initialRules.length > 0) {
      return initialRules.map((r) => ({
        category: r.category,
        unit_price: String(Number(r.unit_price)),
        monthly_zoom_cap: String(r.monthly_zoom_cap),
      }));
    }
    const defaults: Record<string, number> = {
      DUS: 1000,
      TUS: 1000,
      Komite: 300,
      YKS: 300,
    };
    return DEFAULT_CATEGORIES.map((cat) => ({
      category: cat,
      unit_price: String(defaults[cat] ?? 300),
      monthly_zoom_cap: "4",
    }));
  });
  const [savingRules, setSavingRules] = useState(false);

  // Yeni kategori ekleme modalı
  const [addCategoryOpen, setAddCategoryOpen] = useState(false);
  const [newCatName, setNewCatName] = useState("");
  const [newCatPrice, setNewCatPrice] = useState("500");
  const [newCatCap, setNewCatCap] = useState("4");
  const [creatingCategory, setCreatingCategory] = useState(false);

  // Kategori silme onay modalı
  const [deletingCategory, setDeletingCategory] = useState<string | null>(null);
  const [deletingCatLoading, setDeletingCatLoading] = useState(false);

  // Yeni koç modalı
  const [createOpen, setCreateOpen] = useState(false);
  const [createMode, setCreateMode] = useState<"password" | "invite">("password");
  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newSpecialty, setNewSpecialty] = useState<Specialty>("DUS");
  const [newPassword, setNewPassword] = useState("");
  const [creatingCoach, setCreatingCoach] = useState(false);

  // Koç düzenleme modalı
  const [editingCoach, setEditingCoach] = useState<Profile | null>(null);
  const [editName, setEditName] = useState("");
  const [editSpecialty, setEditSpecialty] = useState<Specialty>("DUS");
  const [savingCoach, setSavingCoach] = useState(false);

  // Aktif / Pasif onay modalı
  const [togglingCoach, setTogglingCoach] = useState<Profile | null>(null);
  const [togglingStatus, setTogglingStatus] = useState(false);

  // Dinamik uzmanlık seçenekleri (tüm tanımlı kategoriler + varsayılan kombinasyonlar)
  const specialtyOptions = useMemo(() => {
    const set = new Set<string>([
      ...DEFAULT_SPECIALTIES,
      ...rulesList.map((r) => r.category),
    ]);
    return Array.from(set).sort((a, b) => a.localeCompare(b, "tr"));
  }, [rulesList]);

  const activeStudentsByCoach = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of students) {
      if (s.status === "Aktif") {
        counts.set(s.assigned_coach_id, (counts.get(s.assigned_coach_id) ?? 0) + 1);
      }
    }
    return counts;
  }, [students]);

  async function handleCreateCategory(e: FormEvent) {
    e.preventDefault();
    const trimmed = newCatName.trim();
    if (trimmed.length < 2) {
      toast.error("Kategori adı en az 2 karakter olmalıdır.");
      return;
    }

    setCreatingCategory(true);
    try {
      const res = await fetch("/api/admin/pricing-rules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category: trimmed,
          unit_price: Number(newCatPrice),
          monthly_zoom_cap: Number(newCatCap),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Kategori eklenemedi.");
        return;
      }

      const added: PricingRule = data.rule;
      setRulesList((prev) =>
        [
          ...prev,
          {
            category: added.category,
            unit_price: String(Number(added.unit_price)),
            monthly_zoom_cap: String(added.monthly_zoom_cap),
          },
        ].sort((a, b) => a.category.localeCompare(b.category, "tr"))
      );
      toast.success(data.message || `"${added.category}" kategorisi eklendi.`);
      setAddCategoryOpen(false);
      setNewCatName("");
      setNewCatPrice("500");
      setNewCatCap("4");
    } catch {
      toast.error("Kategori eklenirken sunucu hatası oluştu.");
    } finally {
      setCreatingCategory(false);
    }
  }

  async function handleConfirmDeleteCategory() {
    if (!deletingCategory) return;
    setDeletingCatLoading(true);
    try {
      const res = await fetch(
        `/api/admin/pricing-rules?category=${encodeURIComponent(deletingCategory)}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Kategori silinemedi.");
        return;
      }
      setRulesList((prev) => prev.filter((r) => r.category !== deletingCategory));
      toast.success(data.message || "Kategori silindi.");
      setDeletingCategory(null);
    } catch {
      toast.error("Kategori silinirken hata oluştu.");
    } finally {
      setDeletingCatLoading(false);
    }
  }

  async function handleCreateCoach(e: FormEvent) {
    e.preventDefault();
    setCreatingCoach(true);
    try {
      const payload =
        createMode === "password"
          ? {
              mode: "password",
              full_name: newName,
              email: newEmail,
              specialty: newSpecialty,
              password: newPassword,
            }
          : {
              mode: "invite",
              full_name: newName,
              email: newEmail,
              specialty: newSpecialty,
            };

      const res = await fetch("/api/admin/coaches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Koç hesabı oluşturulamadı.");
        return;
      }

      setCoaches((prev) => [data.coach, ...prev]);
      toast.success(data.message || "Yeni koç hesabı oluşturuldu.");
      setCreateOpen(false);
      setNewName("");
      setNewEmail("");
      setNewPassword("");
    } catch {
      toast.error("Sunucu hatası oluştu.");
    } finally {
      setCreatingCoach(false);
    }
  }

  function openEditCoach(coach: Profile) {
    setEditingCoach(coach);
    setEditName(coach.full_name);
    setEditSpecialty(coach.specialty || specialtyOptions[0] || "DUS");
  }

  async function handleSaveCoach(e: FormEvent) {
    e.preventDefault();
    if (!editingCoach) return;
    setSavingCoach(true);
    try {
      const res = await fetch(`/api/admin/coaches/${editingCoach.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: editName,
          specialty: editSpecialty,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Koç bilgileri güncellenemedi.");
        return;
      }
      setCoaches((prev) =>
        prev.map((c) => (c.id === editingCoach.id ? data.coach : c))
      );
      toast.success("Koç bilgileri güncellendi.");
      setEditingCoach(null);
    } catch {
      toast.error("Sunucu hatası oluştu.");
    } finally {
      setSavingCoach(false);
    }
  }

  async function handleConfirmToggleActive() {
    if (!togglingCoach) return;
    setTogglingStatus(true);
    const nextActive = !togglingCoach.is_active;
    try {
      const res = await fetch(`/api/admin/coaches/${togglingCoach.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_active: nextActive }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Durum değiştirilemedi.");
        return;
      }
      setCoaches((prev) =>
        prev.map((c) => (c.id === togglingCoach.id ? data.coach : c))
      );
      toast.success(
        nextActive
          ? `${togglingCoach.full_name} tekrar aktif duruma alındı.`
          : `${togglingCoach.full_name} pasif duruma alındı; sisteme girişi engellendi.`
      );
      setTogglingCoach(null);
    } catch {
      toast.error("İşlem sırasında hata oluştu.");
    } finally {
      setTogglingStatus(false);
    }
  }

  async function handleSavePricingRules(e: FormEvent) {
    e.preventDefault();
    setSavingRules(true);
    try {
      const payload = {
        rules: rulesList.map((r) => ({
          category: r.category,
          unit_price: Number(r.unit_price),
          monthly_zoom_cap: Number(r.monthly_zoom_cap),
        })),
      };

      const res = await fetch("/api/admin/pricing-rules", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Ayarlar kaydedilemedi.");
        return;
      }
      toast.success(data.message || "Ücretlendirme kuralları güncellendi.");
    } catch {
      toast.error("Ayarlar kaydedilirken hata oluştu.");
    } finally {
      setSavingRules(false);
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-[#1B365D] tracking-tight">
          Koç Yönetimi &amp; Sistem Ayarları
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Koç hesaplarını yönetin, yeni kategoriler ekleyin ve kategori bazlı birim
          ücretler ile aylık Zoom sınırını güncelleyin.
        </p>
      </div>

      {/* Bölüm 1: Koç Yönetimi */}
      <section className="rounded-2xl bg-white border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-[#1B365D]/10 text-[#1B365D] flex items-center justify-center">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#1B365D]">Koç Hesapları</h2>
              <p className="text-xs text-slate-500">
                {coaches.filter((c) => c.is_active).length} aktif / {coaches.length}{" "}
                toplam koç
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#1B365D] hover:bg-[#152b4a] text-white text-sm font-semibold px-4 py-2 shadow-sm transition cursor-pointer"
          >
            <UserPlus className="h-4 w-4" />
            Yeni Koç Oluştur / Davet Et
          </button>
        </div>

        {!isServiceRoleConfigured && (
          <div className="mx-5 mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 flex items-start gap-2.5">
            <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
            <span>
              Yeni koç hesabı oluşturma veya e-posta daveti göndermek için sunucu
              ortamında{" "}
              <code className="font-mono bg-amber-100 px-1 rounded">
                SUPABASE_SERVICE_ROLE_KEY
              </code>{" "}
              tanımlanmalıdır.
            </span>
          </div>
        )}

        <div className="overflow-x-auto mt-2">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-y border-slate-200">
              <tr>
                <th className="px-5 py-3.5 font-semibold">Koç Adı</th>
                <th className="px-4 py-3.5 font-semibold">E-posta</th>
                <th className="px-4 py-3.5 font-semibold">Uzmanlık</th>
                <th className="px-4 py-3.5 font-semibold text-right">
                  Aktif Öğrenci
                </th>
                <th className="px-4 py-3.5 font-semibold">Kayıt Tarihi</th>
                <th className="px-4 py-3.5 font-semibold">Durum</th>
                <th className="px-5 py-3.5 font-semibold text-right">İşlemler</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {coaches.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-6 py-10 text-center text-sm text-slate-500"
                  >
                    Henüz kayıtlı koç hesabı bulunmuyor.
                  </td>
                </tr>
              ) : (
                coaches.map((coach) => (
                  <tr key={coach.id} className="hover:bg-slate-50/80 transition">
                    <td className="px-5 py-3.5 font-semibold text-[#1B365D]">
                      {coach.full_name}
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">{coach.email}</td>
                    <td className="px-4 py-3.5">
                      <span className="inline-flex rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                        {coach.specialty || "Belirtilmemiş"}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right font-semibold text-slate-800">
                      {activeStudentsByCoach.get(coach.id) ?? 0}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-500 whitespace-nowrap">
                      {formatDateTR(coach.created_at)}
                    </td>
                    <td className="px-4 py-3.5">
                      <ActiveBadge isActive={coach.is_active} />
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditCoach(coach)}
                          title="Düzenle"
                          className="rounded-lg p-1.5 text-slate-500 hover:text-[#1B365D] hover:bg-slate-100 transition cursor-pointer"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setTogglingCoach(coach)}
                          className={cn(
                            "inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer",
                            coach.is_active
                              ? "bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200"
                              : "bg-emerald-50 text-[#0F766E] hover:bg-emerald-100 border border-emerald-200"
                          )}
                        >
                          <Power className="h-3.5 w-3.5" />
                          {coach.is_active ? "Pasif Yap" : "Aktif Yap"}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Bölüm 2: Kategoriler, Ücretlendirme & Zoom Sınırı Ayarları */}
      <section className="rounded-2xl bg-white border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-[#0F766E]/10 text-[#0F766E] flex items-center justify-center">
              <SlidersHorizontal className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#1B365D]">
                Kategoriler, Birim Ücretler &amp; Aylık Zoom Sınırı
              </h2>
              <p className="text-xs text-slate-500">
                Toplam {rulesList.length} kategori tanımlı. Yeni kategori ekleyebilir
                veya mevcut ücret/sınır kurallarını güncelleyebilirsiniz.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setAddCategoryOpen(true)}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F766E] hover:bg-[#0c5f59] text-white text-sm font-semibold px-4 py-2 shadow-sm transition cursor-pointer shrink-0"
          >
            <Plus className="h-4 w-4" />
            Yeni Kategori Ekle
          </button>
        </div>

        <form onSubmit={handleSavePricingRules} className="p-5 sm:p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {rulesList.map((rule, idx) => (
              <div
                key={rule.category}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <CategoryBadge category={rule.category} />
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-semibold text-slate-500">
                      {formatCurrencyTR(Number(rule.unit_price || 0))}
                    </span>
                    <button
                      type="button"
                      onClick={() => setDeletingCategory(rule.category)}
                      title={`${rule.category} kategorisini sil`}
                      aria-label={`${rule.category} kategorisini sil`}
                      className="rounded-md p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Birim Ücret (TL)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="10"
                    required
                    value={rule.unit_price}
                    onChange={(e) =>
                      setRulesList((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, unit_price: e.target.value } : item
                        )
                      )
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-[#1B365D]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Aylık Zoom Sınırı
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={31}
                    required
                    value={rule.monthly_zoom_cap}
                    onChange={(e) =>
                      setRulesList((prev) =>
                        prev.map((item, i) =>
                          i === idx
                            ? { ...item, monthly_zoom_cap: e.target.value }
                            : item
                        )
                      )
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-[#0F766E]"
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-2 border-t border-slate-100">
            <p className="text-xs text-slate-500">
              Not: Birim ücret değişiklikleri yalnızca bundan sonra girilecek yeni
              görüşmelere uygulanır; geçmiş görüşmelerin ücret snapshot&apos;ları
              korunur.
            </p>
            <button
              type="submit"
              disabled={savingRules}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#1B365D] hover:bg-[#152b4a] disabled:opacity-60 text-white text-sm font-semibold px-5 py-2.5 shadow-sm transition cursor-pointer shrink-0"
            >
              <Save className="h-4 w-4" />
              {savingRules ? "Kaydediliyor..." : "Ücret Ayarlarını Kaydet"}
            </button>
          </div>
        </form>
      </section>

      {/* Yeni Kategori Ekleme Modalı */}
      <Modal
        open={addCategoryOpen}
        onClose={() => setAddCategoryOpen(false)}
        title="Yeni Kategori Ekle"
        description="Eklenen kategori anında öğrenci kaydı, filtreler ve hakediş hesaplamalarında kullanılabilir."
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleCreateCategory} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Kategori Adı
            </label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={40}
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder="Örn. LGS, KPSS, ALES, USMLE"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3.5">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Birim Ücret (TL)
              </label>
              <input
                type="number"
                min={0}
                step="10"
                required
                value={newCatPrice}
                onChange={(e) => setNewCatPrice(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold text-[#1B365D]"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Aylık Zoom Sınırı
              </label>
              <input
                type="number"
                min={1}
                max={31}
                required
                value={newCatCap}
                onChange={(e) => setNewCatCap(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold text-[#0F766E]"
              />
            </div>
          </div>

          <div className="pt-2 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setAddCategoryOpen(false)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Vazgeç
            </button>
            <button
              type="submit"
              disabled={creatingCategory}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F766E] hover:bg-[#0c5f59] disabled:opacity-60 px-4 py-2 text-sm font-semibold text-white cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              {creatingCategory ? "Ekleniyor..." : "Kategoriyi Ekle"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Kategori Silme Onay Modalı */}
      <ConfirmModal
        open={Boolean(deletingCategory)}
        onClose={() => setDeletingCategory(null)}
        onConfirm={handleConfirmDeleteCategory}
        variant="danger"
        loading={deletingCatLoading}
        title="Kategoriyi Sil"
        message={
          deletingCategory
            ? `"${deletingCategory}" kategorisini silmek istiyor musunuz? Bu kategoriye kayıtlı öğrenci bulunuyorsa sistem silme işlemini engelleyecektir.`
            : ""
        }
        confirmLabel="Evet, Sil"
      />

      {/* Yeni Koç Oluşturma Modalı */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Yeni Koç Hesabı Oluştur"
        description="Doğrudan şifre belirleyebilir veya koça e-posta davet bağlantısı gönderebilirsiniz."
      >
        <form onSubmit={handleCreateCoach} className="space-y-4">
          <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setCreateMode("password")}
              className={cn(
                "flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition cursor-pointer",
                createMode === "password"
                  ? "bg-[#1B365D] text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              )}
            >
              <KeyRound className="h-3.5 w-3.5" />
              Şifre ile Oluştur
            </button>
            <button
              type="button"
              onClick={() => setCreateMode("invite")}
              className={cn(
                "flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition cursor-pointer",
                createMode === "invite"
                  ? "bg-[#0F766E] text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              )}
            >
              <Mail className="h-3.5 w-3.5" />
              Davet Linki Gönder
            </button>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Ad Soyad
            </label>
            <input
              type="text"
              required
              minLength={2}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Örn. Dr. Ayşe Korkmaz"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              E-posta Adresi
            </label>
            <input
              type="email"
              required
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="ayse.korkmaz@kurum.com"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Uzmanlık Alanı
            </label>
            <select
              value={newSpecialty}
              onChange={(e) => setNewSpecialty(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {specialtyOptions.map((sp) => (
                <option key={sp} value={sp}>
                  {sp}
                </option>
              ))}
            </select>
          </div>

          {createMode === "password" ? (
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Başlangıç Şifresi (en az 8 karakter)
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
            </div>
          ) : (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-900">
              Koçun e-posta adresine şifresini kendisinin belirleyebileceği tek
              kullanımlık güvenli davet bağlantısı gönderilecektir.
            </div>
          )}

          <div className="pt-2 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Vazgeç
            </button>
            <button
              type="submit"
              disabled={creatingCoach}
              className="rounded-xl bg-[#1B365D] hover:bg-[#152b4a] disabled:opacity-60 px-4 py-2 text-sm font-semibold text-white cursor-pointer"
            >
              {creatingCoach
                ? "İşleniyor..."
                : createMode === "invite"
                ? "Davet Gönder"
                : "Hesabı Oluştur"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Koç Düzenleme Modalı */}
      <Modal
        open={Boolean(editingCoach)}
        onClose={() => setEditingCoach(null)}
        title="Koç Bilgilerini Düzenle"
      >
        <form onSubmit={handleSaveCoach} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Ad Soyad
            </label>
            <input
              type="text"
              required
              minLength={2}
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Uzmanlık Alanı
            </label>
            <select
              value={editSpecialty}
              onChange={(e) => setEditSpecialty(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {!specialtyOptions.includes(editSpecialty) && (
                <option value={editSpecialty}>{editSpecialty}</option>
              )}
              {specialtyOptions.map((sp) => (
                <option key={sp} value={sp}>
                  {sp}
                </option>
              ))}
            </select>
          </div>

          <div className="pt-2 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setEditingCoach(null)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Vazgeç
            </button>
            <button
              type="submit"
              disabled={savingCoach}
              className="rounded-xl bg-[#0F766E] hover:bg-[#0c5f59] disabled:opacity-60 px-4 py-2 text-sm font-semibold text-white cursor-pointer"
            >
              {savingCoach ? "Kaydediliyor..." : "Güncelle"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Aktif/Pasif Onay Modalı */}
      <ConfirmModal
        open={Boolean(togglingCoach)}
        onClose={() => setTogglingCoach(null)}
        onConfirm={handleConfirmToggleActive}
        variant={togglingCoach?.is_active ? "warning" : "primary"}
        loading={togglingStatus}
        title={
          togglingCoach?.is_active ? "Koç Hesabını Pasif Yap" : "Koç Hesabını Aktif Yap"
        }
        message={
          togglingCoach?.is_active
            ? `${togglingCoach.full_name} hesabını pasif duruma almak istiyor musunuz? Pasif koçlar sisteme giriş yapamaz ancak geçmiş hakediş ve görüşme kayıtları korunur.`
            : `${togglingCoach?.full_name} hesabını tekrar aktif duruma almak istiyor musunuz?`
        }
        confirmLabel={togglingCoach?.is_active ? "Pasif Yap" : "Aktif Yap"}
      />
    </div>
  );
}
