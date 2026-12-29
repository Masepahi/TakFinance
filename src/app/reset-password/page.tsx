import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { Coffee, Info } from "lucide-react";
import { APP_NAME, isSupabaseConfigured } from "@/lib/env";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SuspenseLoader } from "@/components/ui/suspense-loader";
import { ResetPasswordForm } from "./reset-password-form";

export const metadata: Metadata = { title: "تغییر رمز عبور" };

/**
 * صفحه تغییر رمز عبور — مقصد redirectTo در ایمیل بازیابی Supabase.
 * باید در مسیرهای عمومی باشد (proxy آن را به /login هدایت نکند) تا کاربر
 * واردنشده بتواند کد/توکن بازیابی را پردازش کند.
 */
export default function ResetPasswordPage() {
  const configured = isSupabaseConfigured;
  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center gap-2 text-center">
          <span aria-hidden className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-primary-fg shadow-card">
            <Coffee className="h-6 w-6" />
          </span>
          <div>
            <h1 className="text-lg font-bold text-foreground">تغییر رمز عبور {APP_NAME}</h1>
            <p className="mt-1 text-sm text-muted">رمز عبور جدید خود را انتخاب کنید.</p>
          </div>
        </div>

        {configured ? (
          <Suspense fallback={<SuspenseLoader text="در حال بررسی لینک بازیابی…" />}>
            <ResetPasswordForm />
          </Suspense>
        ) : (
          <Card className="p-5">
            <p className="flex items-start gap-2 text-sm text-muted">
              <Info aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
              <span>اتصال Supabase هنوز پیکربندی نشده است؛ تغییر رمز عبور در دسترس نیست.</span>
            </p>
          </Card>
        )}

        <p className="mt-5 text-center text-xs">
          <Button asChild variant="link" size="sm">
            <Link href="/login">بازگشت به صفحه ورود</Link>
          </Button>
        </p>
      </div>
    </main>
  );
}
