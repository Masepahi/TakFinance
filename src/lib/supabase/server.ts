/**
 * کلاینت Supabase برای سمت سرور (Server Components / Server Actions).
 *
 * از کلید عمومی `anon` استفاده می‌کند و نشست کاربر را از کوکی‌ها می‌خواند،
 * بنابراین درخواست‌ها تابع سیاست‌های RLS همان کاربر اجرا می‌شوند.
 *
 * نکته Cache Components (Next.js 16): خواندن `cookies()` باید داخل یک
 * کامپوننت درون `<Suspense>` انجام شود تا پوسته استاتیک صفحه حفظ شود.
 */

import { createServerClient as createSupabaseServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isSupabaseConfigured } from "@/lib/env";

/** ساخت کلاینت سمت سرور. باید `await` شود چون `cookies()` ناهمگام است. */
export async function getServerClient(): Promise<SupabaseClient> {
  if (!isSupabaseConfigured) {
    throw new Error(
      "اتصال Supabase پیکربندی نشده است. فایل ‎.env.local را بر اساس ‎.env.example تکمیل کنید.",
    );
  }

  const cookieStore = await cookies();

  return createSupabaseServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options),
          );
        } catch {
          // در Server Component فقط خواندن مجاز است؛ نوشتن در Server Action
          // یا Route Handler انجام می‌شود. خطای نوشتن در اینجا بی‌خطر است.
        }
      },
    },
  });
}
