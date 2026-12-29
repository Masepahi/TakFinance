"use client";

import Link from "next/link";
import { useActionState } from "react";
import { CircleCheck, Mail } from "lucide-react";
import type { PasswordResetRequestState } from "@/lib/auth/types";
import { requestPasswordResetAction } from "@/lib/auth/actions";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, FieldLabel } from "@/components/ui/field";
import { FormError } from "@/components/ui/form-error";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";

/**
 * فرم بازیابی رمز عبور. در صورت موفقیت، حالت تأیید با همان کارت نشان داده
 * می‌شود (state.message از اکشن می‌آید)؛ خطاها با FormError نشان داده می‌شوند.
 */
export function ForgotPasswordForm() {
  const [state, formAction] = useActionState(
    requestPasswordResetAction,
    {} as PasswordResetRequestState,
  );

  return (
    <Card className="p-5">
      {state.success ? (
        <div className="space-y-3 text-center">
          <span aria-hidden className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-success-soft text-success">
            <CircleCheck className="h-5 w-5" />
          </span>
          <p className="text-sm font-semibold text-foreground">ایمیل بازیابی ارسال شد</p>
          <p role="status" className="text-xs leading-6 text-muted">{state.message}</p>
          <p className="text-[11px] leading-5 text-muted">
            لینک ایمیل شما را به صفحه «تغییر رمز عبور» می‌برد. اگر ایمیل نرسید، پوشه هرزنامه را ببینید یا دوباره تلاش کنید.
          </p>
          <Button asChild size="sm">
            <Link href="/login">بازگشت به ورود</Link>
          </Button>
        </div>
      ) : (
        <form action={formAction} noValidate className="space-y-4">
          <Field>
            <FieldLabel htmlFor="forgot-email">ایمیل</FieldLabel>
            <Input
              id="forgot-email"
              name="email"
              type="email"
              dir="ltr"
              autoComplete="email"
              inputMode="email"
              required
              placeholder="name@example.com"
            />
          </Field>
          <FormError message={state.error} />
          <SubmitButton variant="default" size="lg" className="w-full" pendingText="در حال ارسال…">
            <Mail aria-hidden className="h-4 w-4" />
            ارسال لینک بازیابی
          </SubmitButton>
        </form>
      )}
    </Card>
  );
}
