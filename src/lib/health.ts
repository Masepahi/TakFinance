/**
 * بررسی‌های سلامت سیستم — فقط سمت سرور.
 * مقادیر کلیدها هرگز برگردانده نمی‌شوند؛ فقط «وجود» آن‌ها گزارش می‌شود.
 */

import "server-only";
import { getPublicConfigStatus } from "@/lib/env";
import { getServerConfigStatus } from "@/lib/env.server";

export type CheckStatus = "ok" | "warning" | "error" | "unknown";

export interface SystemCheck {
  id: string;
  label: string;
  status: CheckStatus;
  detail: string;
}

const CHECK_TIMEOUT_MS = 5000;

/** بررسی دسترسی‌پذیری سرویس Supabase (بدون نیاز به جدول یا نشست). */
async function checkSupabaseReachable(url: string): Promise<SystemCheck> {
  if (!url) {
    return {
      id: "supabase-reachable",
      label: "دسترسی به Supabase",
      status: "unknown",
      detail: "پیکربندی نشده است — پس از ساخت پروژه Supabase و ثبت کلیدها فعال می‌شود.",
    };
  }

  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      throw new Error("پروتکل نامعتبر");
    }
  } catch {
    return {
      id: "supabase-reachable",
      label: "دسترسی به Supabase",
      status: "error",
      detail: "آدرس NEXT_PUBLIC_SUPABASE_URL یک URL معتبر نیست.",
    };
  }

  try {
    const response = await fetch(`${url.replace(/\/$/, "")}/rest/v1/`, {
      method: "GET",
      signal: AbortSignal.timeout(CHECK_TIMEOUT_MS),
      cache: "no-store",
    });

    // 200 = اوکی، 401/403 = سرور در دسترس است ولی کلید معتبر نیست (یعنی شبکه سالم است)
    if (response.ok || response.status === 401 || response.status === 0) {
      return {
        id: "supabase-reachable",
        label: "دسترسی به Supabase",
        status: "ok",
        detail: `سرور Supabase در دسترس است (کد ${response.status}).`,
      };
    }

    return {
      id: "supabase-reachable",
      label: "دسترسی به Supabase",
      status: "warning",
      detail: `سرور پاسخ غیرمنتظره داد (کد ${response.status}).`,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      id: "supabase-reachable",
      label: "دسترسی به Supabase",
      status: "error",
      detail: `به سرور Supabase وصل نشدیم (${message}). اینترنت و درستی آدرس را بررسی کنید.`,
    };
  }
}

/** اجرای همه بررسی‌های سلامت. */
export async function runSystemChecks(): Promise<SystemCheck[]> {
  const pub = getPublicConfigStatus();
  const srv = getServerConfigStatus();

  const urlCheck: SystemCheck = pub.supabaseUrlConfigured
    ? {
        id: "supabase-url",
        label: "آدرس Supabase",
        status: "ok",
        detail: "پیکربندی شده است.",
      }
    : {
        id: "supabase-url",
        label: "آدرس Supabase",
        status: "warning",
        detail: "NEXT_PUBLIC_SUPABASE_URL خالی است.",
      };

  const anonCheck: SystemCheck = pub.supabaseAnonKeyConfigured
    ? {
        id: "supabase-anon-key",
        label: "کلید عمومی (anon)",
        status: "ok",
        detail: "پیکربندی شده است.",
      }
    : {
        id: "supabase-anon-key",
        label: "کلید عمومی (anon)",
        status: "warning",
        detail: "NEXT_PUBLIC_SUPABASE_ANON_KEY خالی است.",
      };

  const serviceRoleCheck: SystemCheck = srv.serviceRoleKeyConfigured
    ? {
        id: "service-role",
        label: "کلید سطح مدیر (service_role)",
        status: "ok",
        detail: "فقط در سمت سرور پیکربندی شده است.",
      }
    : {
        id: "service-role",
        label: "کلید سطح مدیر (service_role)",
        status: "unknown",
        detail:
          "SUPABASE_SERVICE_ROLE_KEY ثبت نشده. برای پشتیبان‌گیری و عملیات مدیریتی لازم است.",
      };

  const reachability = await checkSupabaseReachable(
    pub.supabaseUrlConfigured ? process.env.NEXT_PUBLIC_SUPABASE_URL ?? "" : "",
  );

  return [urlCheck, anonCheck, serviceRoleCheck, reachability];
}

/** جمع‌بندی وضعیت کلی از روی بررسی‌ها. */
export function summarize(checks: SystemCheck[]): {
  status: CheckStatus;
  label: string;
} {
  if (checks.some((c) => c.status === "error")) {
    return { status: "error", label: "خطا" };
  }
  if (checks.some((c) => c.status === "warning" || c.status === "unknown")) {
    return { status: "warning", label: "نیاز به پیکربندی" };
  }
  return { status: "ok", label: "سالم" };
}
