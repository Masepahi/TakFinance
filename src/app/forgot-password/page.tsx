import type { Metadata } from "next";
import Link from "next/link";
import { Coffee, Info } from "lucide-react";
import { APP_NAME, isSupabaseConfigured } from "@/lib/env";
import { ForgotPasswordForm } from "./forgot-password-form";

export const metadata: Metadata = { title: "بازیابی رمز عبور" };

export default function ForgotPasswordPage() {
  const configured = isSupabaseConfigured;
  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center gap-2 text-center">
          <span aria-hidden className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-primary-fg shadow-card">
            <Coffee className="h-6 w-6" />
          </span>
          <div>
            <h1 className="text-lg font-bold text-foreground">بازیابی رمز عبور {APP_NAME}</h1>
            <p className="mt-1 text-sm text-muted">ایمیل حساب خود را وارد کنید تا لینک تغییر رمز برایتان ارسال شود.</p>
          </div>
        </div>

        {configured ? (
          <ForgotPasswordForm />
        ) : (
          <div className="rounded-xl border border-border bg-surface p-5 shadow-card">
            <p className="flex items-start gap-2 text-sm text-muted">
              <Info aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
              <span>
                اتصال Supabase هنوز پیکربندی نشده است. پس از تکمیل{" "}
                <code dir="ltr" className="rounded bg-background px-1 py-0.5 text-xs">.env.local</code>{" "}
                بازیابی رمز فعال می‌شود.
              </span>
            </p>
          </div>
        )}

        <p className="mt-5 text-center text-xs">
          <Link href="/login" className="font-medium text-primary hover:underline">بازگشت به صفحه ورود</Link>
        </p>
      </div>
    </main>
  );
}
