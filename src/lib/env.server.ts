/**
 * پیکربندی محرمانه سمت سرور.
 *
 * این ماژول با `server-only` قفل شده است؛ اگر در کد سمت کلاینت وارد شود،
 * هنگام ساخت پروژه با خطای واضح متوقف می‌شود. این یک لایه امنیتی اضافه
 * در کنار بررسی‌های زمان اجراست.
 */

import "server-only";

/** کلید service_role — دسترسی کامل و دور زدن RLS. فقط سمت سرور. */
export const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "";

/** آیا کلید service_role پیکربندی شده است؟ (فقط «وجود»، نه «مقدار») */
export const isServiceRoleConfigured = Boolean(SUPABASE_SERVICE_ROLE_KEY);

export function getServerConfigStatus() {
  return {
    serviceRoleKeyConfigured: isServiceRoleConfigured,
    nodeEnv: process.env.NODE_ENV || "development",
  };
}
