/**
 * Proxy (جانشین Middleware در Next.js 16) — کنترل دسترسی درخواست‌ها.
 *
 * وظایف:
 *  1. تازه‌سازی نشست Supabase روی کوکی‌ها (الگوی رسمی @supabase/ssr)
 *  2. هدایت کاربران واردنشده به /login (بررسی خوش‌بینانه — کنترل واقعی در
 *     صفحه‌ها، Server Actions و سیاست‌های RLS پایگاه داده انجام می‌شود)
 *  3. هدایت کاربر واردشده از /login به داشبورد
 *
 * اگر Supabase پیکربندی نشده باشد، همه‌چیز بدون مانع رد می‌شود تا برنامه در
 * حالت توسعه/بدون پایگاه داده (M0) کار کند و صفحه سلامت سیستم قابل مشاهده بماند.
 */

import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isSupabaseConfigured } from "@/lib/env";
import { isPublicPath } from "@/lib/auth/routes";

export async function proxy(request: NextRequest) {
  if (!isSupabaseConfigured) {
    return NextResponse.next();
  }

  let response = NextResponse.next({ request });

  try {
    const supabase = createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    });

    const {
      data: { user },
    } = await supabase.auth.getUser();

    const pathname = request.nextUrl.pathname;

    if (!user && !isPublicPath(pathname)) {
      const url = request.nextUrl.clone();
      url.pathname = "/login";
      url.search = "";
      if (pathname !== "/") {
        url.searchParams.set("next", pathname);
      }
      return NextResponse.redirect(url);
    }

    if (user && pathname === "/login") {
      const url = request.nextUrl.clone();
      url.pathname = "/";
      url.search = "";
      return NextResponse.redirect(url);
    }

    return response;
  } catch (error) {
    // خطای شبکه/پیکربندی نباید کل برنامه را قفل کند؛ صفحه‌ها و Server Actions
    // خودشان کاربر را دوباره بررسی می‌کنند.
    console.error(
      "proxy session check failed:",
      error instanceof Error ? error.message : "unknown error",
    );
    return NextResponse.next();
  }
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icon.svg|manifest.json|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff2)$).*)",
  ],
};
