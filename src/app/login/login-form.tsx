"use client";

import Link from "next/link";
import { useActionState } from "react";
import { LogIn } from "lucide-react";
import { initialActionState } from "@/lib/action-state";
import { signInAction } from "@/lib/auth/actions";
import { Card } from "@/components/ui/card";
import { Field, FieldLabel } from "@/components/ui/field";
import { FormError } from "@/components/ui/form-error";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";

/**
 * فرم ورود. کارت با Card استاندارد و خطاها با FormError نشان داده می‌شوند؛
 * redirect موفق ورود در خود اکشن انجام می‌شود (ناوبری واقعی).
 */
export function LoginForm() {
  const [state, formAction] = useActionState(signInAction, initialActionState);

  return (
    <Card className="p-5">
      <form action={formAction} noValidate className="space-y-4">
        <Field>
          <FieldLabel htmlFor="login-email">ایمیل</FieldLabel>
          <Input
            id="login-email"
            name="email"
            type="email"
            dir="ltr"
            autoComplete="email"
            inputMode="email"
            required
            placeholder="name@example.com"
          />
        </Field>

        <Field>
          <FieldLabel htmlFor="login-password">رمز عبور</FieldLabel>
          <Input
            id="login-password"
            name="password"
            type="password"
            dir="ltr"
            autoComplete="current-password"
            required
          />
          <div className="text-end">
            <Link
              href="/forgot-password"
              className="text-xs font-medium text-primary hover:underline"
            >
              رمز عبور را فراموش کرده‌اید؟
            </Link>
          </div>
        </Field>

        <FormError message={state.error} />

        <SubmitButton variant="default" size="lg" className="w-full" pendingText="در حال ورود…">
          <LogIn aria-hidden className="h-4 w-4" />
          ورود به سیستم
        </SubmitButton>
      </form>
    </Card>
  );
}
