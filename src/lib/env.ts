/**
 * پیکربندی عمومی برنامه — این ماژول برای استفاده در سمت کلاینت نیز امن است.
 *
 * فقط متغیرهایی با پیشوند `NEXT_PUBLIC_` اینجا قرار می‌گیرند.
 * کلیدهای محرمانه (مثل SUPABASE_SERVICE_ROLE_KEY) باید در `env.server.ts` باشند.
 */

export const APP_NAME = process.env.NEXT_PUBLIC_APP_NAME || "کافه تاک‌یارد";

/** منطقه زمانی پیش‌فرض گزارش‌ها. */
export const TIMEZONE = process.env.NEXT_PUBLIC_TIMEZONE || "Asia/Tehran";

/** آدرس پروژه Supabase (عمومی). */
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "";

/** کلید anon عمومی Supabase. امنیت واقعی از طریق RLS تأمین می‌شود. */
export const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";

/** آیا اتصال Supabase پیکربندی شده است؟ */
export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

/**
 * وضعیت پیکربندی — برای نمایش در صفحه سلامت سیستم.
 * هرگز مقدار واقعی کلیدها را برنمی‌گرداند.
 */
export function getPublicConfigStatus() {
  return {
    appName: APP_NAME,
    timezone: TIMEZONE,
    supabaseUrlConfigured: Boolean(SUPABASE_URL),
    supabaseAnonKeyConfigured: Boolean(SUPABASE_ANON_KEY),
    supabaseReady: isSupabaseConfigured,
  };
}
