"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Eye,
  EyeOff,
  GraduationCap,
  Lock,
  Mail,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";

interface LoginFormProps {
  isConfigured: boolean;
  initialErrorCode: string | null;
}

export function LoginForm({ isConfigured, initialErrorCode }: LoginFormProps) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  const initialBanner =
    initialErrorCode === "pasif"
      ? "Hesabınız yönetici tarafından pasif duruma alınmıştır. Lütfen yöneticinizle iletişime geçin."
      : initialErrorCode === "gecersiz_link"
      ? "Davet veya doğrulama bağlantısının süresi dolmuş olabilir. Lütfen yöneticinizden yeni bağlantı isteyin."
      : null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!isConfigured) {
      toast.error("Supabase ortam değişkenleri yapılandırılmamış.");
      return;
    }

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !password) {
      toast.error("Lütfen e-posta ve şifre alanlarını doldurun.");
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase.auth.signInWithPassword({
        email: trimmedEmail,
        password,
      });

      if (error || !data.user) {
        toast.error("E-posta veya şifre hatalı. Lütfen bilgilerinizi kontrol edin.");
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role, is_active, full_name")
        .eq("id", data.user.id)
        .maybeSingle();

      if (profileError || !profile) {
        await supabase.auth.signOut();
        toast.error(
          "Kullanıcı profiliniz bulunamadı. Lütfen sistem yöneticisine başvurun."
        );
        return;
      }

      if (!profile.is_active) {
        await supabase.auth.signOut();
        toast.error(
          "Hesabınız pasif durumdadır. Giriş yapabilmek için yöneticinizle iletişime geçin."
        );
        return;
      }

      toast.success(`Hoş geldiniz, ${profile.full_name}`);
      router.replace(profile.role === "admin" ? "/admin" : "/koc");
      router.refresh();
    } catch {
      toast.error("Giriş yapılırken beklenmeyen bir hata oluştu.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-slate-50">
      {/* Sol Kurumsal Tanıtım Paneli */}
      <div className="lg:w-1/2 bg-[#1B365D] text-white p-8 lg:p-16 flex flex-col justify-between relative overflow-hidden">
        <div
          className="pointer-events-none absolute -top-24 -right-24 h-96 w-96 rounded-full opacity-15"
          style={{ background: "radial-gradient(circle, #0F766E 0%, transparent 70%)" }}
        />
        <div
          className="pointer-events-none absolute -bottom-24 -left-24 h-80 w-80 rounded-full opacity-10"
          style={{ background: "radial-gradient(circle, #38bdf8 0%, transparent 70%)" }}
        />

        <div className="relative z-10 flex items-center gap-3">
          <div className="h-11 w-11 rounded-xl bg-[#0F766E] flex items-center justify-center shadow-lg">
            <GraduationCap className="h-6 w-6 text-white" />
          </div>
          <div>
            <p className="text-lg font-bold tracking-tight">Koçluk &amp; Hakediş</p>
            <p className="text-xs text-slate-300">Kurumsal Yönetim Platformu</p>
          </div>
        </div>

        <div className="relative z-10 my-12 lg:my-0 max-w-lg">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-emerald-200 ring-1 ring-white/15 mb-5">
            <ShieldCheck className="h-3.5 w-3.5" />
            Rol Bazlı İzole Erişim &amp; 15-15 Dönem Takibi
          </span>
          <h1 className="text-3xl lg:text-4xl font-bold tracking-tight leading-tight">
            Koçluk süreçleri ve aylık hakediş yönetimi tek platformda.
          </h1>
          <p className="mt-4 text-slate-300 text-sm lg:text-base leading-relaxed">
            Dağınık klasör ve Excel tablolarına son verin. Öğrenci kayıtları, Zoom
            görüşme takibi, 4 görüşme sınırı kontrolü, önceki dönem devirleri ve
            tek tıkla Excel hakediş raporlaması güvenli şekilde yönetilir.
          </p>

          <div className="mt-8 grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-xl bg-white/5 border border-white/10 p-4">
              <p className="text-emerald-300 font-semibold text-sm">15–15 Dönem</p>
              <p className="text-xs text-slate-300 mt-1">
                Otomatik dönem gruplama ve dönem kilitleme
              </p>
            </div>
            <div className="rounded-xl bg-white/5 border border-white/10 p-4">
              <p className="text-emerald-300 font-semibold text-sm">Katı İzolasyon</p>
              <p className="text-xs text-slate-300 mt-1">
                Her koç yalnızca kendi öğrencilerini ve kazancını görür
              </p>
            </div>
            <div className="rounded-xl bg-white/5 border border-white/10 p-4">
              <p className="text-emerald-300 font-semibold text-sm">3 Sayfalı Excel</p>
              <p className="text-xs text-slate-300 mt-1">
                Ödeme özeti, toplantı detayı ve koç durumları
              </p>
            </div>
          </div>
        </div>

        <p className="relative z-10 text-xs text-slate-400">
          © {new Date().getFullYear()} Koçluk, Öğrenci Yönetimi ve Aylık Hakediş Platformu
        </p>
      </div>

      {/* Sağ Giriş Formu */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md">
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-7 sm:p-8">
            <div className="mb-6">
              <h2 className="text-2xl font-bold text-[#1B365D]">Platforma Giriş</h2>
              <p className="text-sm text-slate-500 mt-1">
                Yönetici veya Koç hesabınızla güvenli oturum açın.
              </p>
            </div>

            {!isConfigured && (
              <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">Supabase Bağlantısı Bekleniyor</p>
                    <p className="mt-1 leading-relaxed text-amber-800">
                      <code className="font-mono bg-amber-100 px-1 rounded">.env.example</code>{" "}
                      dosyasını <code className="font-mono bg-amber-100 px-1 rounded">.env.local</code>{" "}
                      olarak kopyalayıp Supabase URL ve anahtarlarınızı ekleyin, ardından{" "}
                      <code className="font-mono bg-amber-100 px-1 rounded">
                        supabase/migrations/001_initial_schema.sql
                      </code>{" "}
                      dosyasını çalıştırın.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {initialBanner && (
              <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-800 flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{initialBanner}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="email"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  E-posta Adresi
                </label>
                <div className="relative">
                  <Mail className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="ornek@kurum.com"
                    className="w-full rounded-xl border border-slate-300 bg-white pl-10 pr-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0F766E] transition"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="password"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  Şifre
                </label>
                <div className="relative">
                  <Lock className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-xl border border-slate-300 bg-white pl-10 pr-11 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0F766E] transition"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Şifreyi gizle" : "Şifreyi göster"}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading || !isConfigured}
                className="w-full rounded-xl bg-[#1B365D] hover:bg-[#152b4a] disabled:opacity-60 disabled:cursor-not-allowed text-white font-semibold py-2.5 px-4 text-sm transition shadow-sm cursor-pointer"
              >
                {loading ? "Giriş yapılıyor..." : "Giriş Yap"}
              </button>
            </form>

            <div className="mt-6 pt-5 border-t border-slate-100 text-center">
              <p className="text-xs text-slate-500">
                Bu sistem dışarıdan kayda kapalıdır. Yeni koç hesapları yalnızca
                yönetici tarafından oluşturulur veya davet bağlantısı ile açılır.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
