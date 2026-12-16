/**
 * کلاینت Supabase با کلید service_role — فقط سمت سرور.
 *
 * ⚠️ این کلید به‌طور کامل به پایگاه داده دسترسی دارد و سیاست‌های RLS را دور می‌زند.
 * فقط برای عملیاتی استفاده شود که واقعاً به دسترسی سطح سیستم نیاز دارند،
 * مثل پشتیبان‌گیری، بایگانی و کارهای برنامه‌ریزی‌شده.
 *
 * هرگز این ماژول را در کد سمت کلاینت وارد نکنید — پکیج `server-only`
 * در زمان ساخت پروژه جلوی آن را می‌گیرد.
 */

import { createClient } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";
import "server-only";
import { SUPABASE_URL } from "@/lib/env";
import { SUPABASE_SERVICE_ROLE_KEY } from "@/lib/env.server";

let adminClient: SupabaseClient | null = null;

export function isAdminClientConfigured(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY);
}

/**
 * دریافت کلاینت سطح مدیریت.
 * اگر کلید service_role پیکربندی نشده باشد خطا می‌دهد.
 */
export function getAdminClient(): SupabaseClient {
  if (!isAdminClientConfigured()) {
    throw new Error(
      "کلید SUPABASE_SERVICE_ROLE_KEY پیکربندی نشده است. این کلید فقط در سمت سرور و در فایل ‎.env.local نگهداری می‌شود.",
    );
  }

  adminClient ??= createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  return adminClient;
}
