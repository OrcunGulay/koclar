import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseEnv } from "@/lib/supabase/env";

export async function middleware(request: NextRequest) {
  const { url, anonKey, isConfigured } = getSupabaseEnv();
  const { pathname } = request.nextUrl;

  // Statik veya herkese açık callback rotaları
  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/api/auth/callback") ||
    pathname === "/favicon.ico"
  ) {
    return NextResponse.next();
  }

  if (!isConfigured) {
    // Supabase ayarlanmamışsa yalnızca /login sayfasını göster
    if (pathname.startsWith("/admin") || pathname.startsWith("/koc")) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = "/login";
      return NextResponse.redirect(loginUrl);
    }
    return NextResponse.next();
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(
        cookiesToSet: { name: string; value: string; options?: CookieOptions }[]
      ) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options)
        );
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const isAdminPath = pathname.startsWith("/admin");
  const isCoachPath = pathname.startsWith("/koc");
  const isLoginPath = pathname === "/login";
  const isRootPath = pathname === "/";

  if (!user) {
    if (isAdminPath || isCoachPath || isRootPath) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = "/login";
      return NextResponse.redirect(loginUrl);
    }
    return response;
  }

  // Oturum varsa rolü doğrula
  const { data: profile } = await supabase
    .from("profiles")
    .select("role, is_active")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile || !profile.is_active) {
    if (isAdminPath || isCoachPath || isRootPath) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = "/login";
      loginUrl.searchParams.set("hata", "pasif");
      return NextResponse.redirect(loginUrl);
    }
    return response;
  }

  const targetHome = profile.role === "admin" ? "/admin" : "/koc";

  if (isLoginPath || isRootPath) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = targetHome;
    redirectUrl.search = "";
    return NextResponse.redirect(redirectUrl);
  }

  if (isAdminPath && profile.role !== "admin") {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = "/koc";
    return NextResponse.redirect(redirectUrl);
  }

  if (isCoachPath && profile.role !== "coach") {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = "/admin";
    return NextResponse.redirect(redirectUrl);
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
