/**
 * کلاینت Supabase برای مرورگر (کد سمت کلاینت).
 *
 * فقط از کلید عمومی `anon` استفاده می‌کند. تمام عملیات حساس (با کلید service_role)
 * باید در `admin.ts` یا از طریق Server Actions انجام شوند.
 */

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/env";

let client: SupabaseClient | null = null;

export function isBrowserClientConfigured(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
}

/**
 * دریافت کلاینت Supabase در مرورگر.
 * اگر پیکربندی نشده باشد خطا می‌دهد تا مشکل به‌جای سکوت کامل دیده شود.
 */
export function getBrowserClient(): SupabaseClient {
  if (!isBrowserClientConfigured()) {
    throw new Error(
      "اتصال Supabase پیکربندی نشده است. فایل ‎.env.local را بر اساس ‎.env.example تکمیل کنید.",
    );
  }

  client ??= createBrowserClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  return client;
}
