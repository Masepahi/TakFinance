import type { Metadata } from "next";
import Link from "next/link";
import { Coffee, Info } from "lucide-react";
import { APP_NAME, isSupabaseConfigured } from "@/lib/env";
import { APP_VERSION } from "@/lib/version";
import { LoginForm } from "./login-form";

export const metadata: Metadata = {
  title: "ورود به سیستم",
};

/**
 * صفحه ورود — بیرون از گروه مسیر (app) تا بدون منو نمایش داده شود.
 *
 * اگر Supabase پیکربندی نشده باشد، به‌جای فرم بی‌فایده، راهنمای اتصال نشان
 * داده می‌شود. (در حالت پیکربندی‌شده، Proxy کاربر واردشده را به داشبورد می‌فرستد.)
 */
export default function LoginPage() {
  const configured = isSupabaseConfigured;

  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center gap-2 text-center">
          <span
            aria-hidden
            className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-primary-fg shadow-card"
          >
            <Coffee className="h-6 w-6" />
          </span>
          <div>
            <h1 className="text-lg font-bold text-foreground">
              ورود به {APP_NAME}
            </h1>
            <p className="mt-1 text-sm text-muted">
              برای دسترسی به بخش‌های مدیریت کافه، وارد حساب خود شوید.
            </p>
          </div>
        </div>

        {configured ? (
          <LoginForm />
        ) : (
          <div className="rounded-xl border border-border bg-surface p-5 shadow-card">
            <div className="flex items-start gap-2.5">
              <Info aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
              <div className="space-y-2 text-sm text-muted">
                <p className="font-semibold text-foreground">
                  پایگاه داده هنوز پیکربندی نشده است
                </p>
                <p>
                  برای فعال‌شدن ورود کاربران، آدرس و کلید عمومی پروژه Supabase را
                  در فایل{" "}
                  <code dir="ltr" className="rounded bg-background px-1 py-0.5 text-xs">
                    .env.local
                  </code>{" "}
                  وارد کنید و برنامه را دوباره اجرا کنید.
                </p>
                <p>
                  راهنمای کامل و بررسی وضعیت در صفحه{" "}
                  <Link href="/health" className="font-medium text-primary hover:underline">
                    سلامت سیستم
                  </Link>{" "}
                  در دسترس است.
                </p>
              </div>
            </div>
          </div>
        )}

        <p className="mt-6 text-center text-[11px] text-muted" dir="ltr">
          {APP_NAME} · v{APP_VERSION}
        </p>
      </div>
    </main>
  );
}
