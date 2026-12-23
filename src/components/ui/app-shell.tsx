"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  CalendarClock,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  Users,
  Video,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import type { Profile } from "@/types/database";

interface NavItem {
  href: string;
  label: string;
  icon: "dashboard" | "students" | "sessions" | "settings" | "summary";
}

const ADMIN_NAV: NavItem[] = [
  { href: "/admin", label: "Genel Bakış & Hakediş", icon: "dashboard" },
  { href: "/admin/ogrenciler", label: "Öğrenciler & Kayıt", icon: "students" },
  { href: "/admin/gorusmeler", label: "Tüm Görüşmeler", icon: "sessions" },
  { href: "/admin/ayarlar", label: "Koç Yönetimi & Ayarlar", icon: "settings" },
];

const COACH_NAV: NavItem[] = [
  { href: "/koc", label: "Özetim", icon: "summary" },
  { href: "/koc/ogrencilerim", label: "Öğrencilerim", icon: "students" },
  { href: "/koc/gorusmeler", label: "Görüşme Ekle & Geçmişim", icon: "sessions" },
];

function renderIcon(icon: NavItem["icon"]) {
  switch (icon) {
    case "dashboard":
      return <BarChart3 className="h-4 w-4" />;
    case "summary":
      return <LayoutDashboard className="h-4 w-4" />;
    case "students":
      return <Users className="h-4 w-4" />;
    case "sessions":
      return <Video className="h-4 w-4" />;
    case "settings":
      return <Settings className="h-4 w-4" />;
  }
}

interface AppShellProps {
  profile: Profile;
  children: ReactNode;
}

export function AppShell({ profile, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const navItems = profile.role === "admin" ? ADMIN_NAV : COACH_NAV;
  const panelLabel = profile.role === "admin" ? "Yönetici Paneli" : "Koç Paneli";

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      toast.success("Güvenli şekilde çıkış yapıldı.");
      router.replace("/login");
      router.refresh();
    } catch {
      toast.error("Çıkış yapılırken bir hata oluştu.");
    } finally {
      setLoggingOut(false);
    }
  }

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#1B365D] text-white">
      <div className="flex items-center justify-between px-5 py-5 border-b border-white/10">
        <div className="flex items-center gap-3 min-w-0">
          <div className="h-10 w-10 rounded-xl bg-[#0F766E] flex items-center justify-center shrink-0 shadow-sm">
            <GraduationCap className="h-5 w-5 text-white" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold tracking-tight truncate">
              Koçluk Platformu
            </p>
            <p className="text-[11px] text-emerald-300 font-medium">{panelLabel}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          aria-label="Menüyü kapat"
          className="lg:hidden rounded-lg p-1.5 text-slate-300 hover:bg-white/10"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {navItems.map((item) => {
          const isExactRoot = item.href === "/admin" || item.href === "/koc";
          const active = isExactRoot
            ? pathname === item.href
            : pathname.startsWith(item.href);

          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={cn(
                "flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition",
                active
                  ? "bg-[#0F766E] text-white shadow-xs"
                  : "text-slate-200 hover:bg-white/10 hover:text-white"
              )}
            >
              {renderIcon(item.icon)}
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="px-4 py-3 mx-3 mb-3 rounded-xl bg-white/5 border border-white/10">
        <div className="flex items-center gap-2 text-[11px] text-emerald-200 font-medium">
          <CalendarClock className="h-3.5 w-3.5 shrink-0" />
          <span>15&apos;ten 15&apos;e Dönem Takibi</span>
        </div>
        <p className="text-[11px] text-slate-300 mt-1 leading-snug">
          Hakedişler her ayın 15&apos;inden sonraki ayın 15&apos;ine hesaplanır.
        </p>
      </div>

      <div className="p-4 border-t border-white/10">
        <div className="flex items-center gap-3 mb-3">
          <div className="h-9 w-9 rounded-full bg-white/15 flex items-center justify-center text-sm font-bold text-white shrink-0">
            {profile.full_name.slice(0, 2).toUpperCase()}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-white truncate">
              {profile.full_name}
            </p>
            <p className="text-[11px] text-slate-300 truncate">
              {profile.role === "admin"
                ? "Sistem Yöneticisi"
                : profile.specialty || "Koç"}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          disabled={loggingOut}
          className="w-full flex items-center justify-center gap-2 rounded-xl bg-white/10 hover:bg-white/15 text-slate-100 text-xs font-semibold py-2 px-3 transition cursor-pointer disabled:opacity-60"
        >
          <LogOut className="h-3.5 w-3.5" />
          {loggingOut ? "Çıkış yapılıyor..." : "Çıkış Yap"}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50">
      {/* Masaüstü Sabit Sol Menü */}
      <aside className="hidden lg:block lg:w-64 lg:shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobil Çekmece Menü */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setMobileOpen(false);
          }}
        >
          <div className="w-72 max-w-[85vw] h-full shadow-2xl">{sidebarContent}</div>
          <div
            className="flex-1 bg-slate-900/50 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      )}

      {/* Ana İçerik Alanı */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Mobil Üst Çubuk */}
        <header className="lg:hidden sticky top-0 z-30 flex items-center justify-between bg-[#1B365D] text-white px-4 py-3 shadow-xs">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Menüyü aç"
              className="rounded-lg p-1.5 hover:bg-white/10"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="text-sm font-bold">Koçluk Platformu</span>
          </div>
          <span className="text-xs text-emerald-200 font-medium truncate max-w-[140px]">
            {profile.full_name}
          </span>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
