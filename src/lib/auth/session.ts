/**
 * نشست کاربر جاری — فقط سمت سرور.
 *
 * «لایه دسترسی به داده» (Data Access Layer): تنها راه خواندن کاربر جاری در
 * کامپوننت‌های سرور. اگر Supabase پیکربندی نشده باشد یا کاربر وارد نشده باشد
 * مقدار null برمی‌گرداند تا برنامه در حالت بدون پایگاه داده هم قابل اجرا بماند.
 */

import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { io } from "next/cache";
import { isSupabaseConfigured } from "@/lib/env";
import { getServerClient } from "@/lib/supabase/server";
import { isRole, type Role } from "./roles";

export interface SessionUser {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  isActive: boolean;
}

interface ProfileRow {
  full_name: string | null;
  role: string | null;
  is_active: boolean | null;
}

/**
 * خواندن کاربر واردشده از روی کوکی نشست و پروفایل او.
 * - کاربر غیرفعال یا بدون پروفایل → null (دسترسی ندارد)
 * - خطای شبکه/پیکربندی → null (به‌جای شکستن صفحه)
 */
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  // Cache Components (Next.js 16): کلاینت Supabase در اعتبارسنجی انقضای توکن
  // داخلی Date.now() می‌خواند؛ با io() خواندن به زمان درخواست منتقل می‌شود تا
  // prerender با خطای «unstable value» متوقف نشود (همان الگوی TodayBadge).
  await io();

  if (!isSupabaseConfigured) {
    return null;
  }

  try {
    const supabase = await getServerClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return null;
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("full_name, role, is_active")
      .eq("id", user.id)
      .maybeSingle<ProfileRow>();

    if (profileError || !profile || profile.is_active !== true) {
      return null;
    }

    // اگر نقش ناشناخته بود، کم‌ترین دسترسی (staff) در نظر گرفته می‌شود.
    const role: Role = isRole(profile.role) ? profile.role : "staff";

    return {
      id: user.id,
      email: user.email ?? "",
      fullName: (profile.full_name ?? "").trim() || user.email || "کاربر",
      role,
      isActive: true,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);

    // خطای «prerender» در Next.js یک سیگنال کنترلی برای معلق‌کردن بخش داینامیک
    // است، نه خطای واقعی؛ باید دوباره پرتاب شود تا Next خودش آن را مدیریت کند.
    if (message.includes("prerendering")) {
      throw error;
    }

    console.error("getCurrentUser failed:", message || "unknown error");
    return null;
  }
});

/** مانند getCurrentUser ولی اگر کاربر وارد نشده باشد به صفحه ورود هدایت می‌کند. */
export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  return user;
}
