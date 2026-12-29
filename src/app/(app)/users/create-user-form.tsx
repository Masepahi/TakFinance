"use client";

import { useActionState } from "react";
import { UserPlus } from "lucide-react";
import { initialActionState } from "@/lib/action-state";
import { ROLES, ROLE_DESCRIPTIONS, ROLE_LABELS } from "@/lib/auth/roles";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { FormError } from "@/components/ui/form-error";
import { Input } from "@/components/ui/input";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { SubmitButton } from "@/components/ui/submit-button";
import { createUserAction } from "./actions";

/**
 * فرم ساخت کاربر جدید (فقط مدیر).
 * در صورت موفقیت، اکشن به فهرست کاربران هدایت می‌کند (ناوبری واقعی)؛
 * خطاها با toast و FormError نشان داده می‌شوند.
 */
export function CreateUserForm({ disabled }: { disabled: boolean }) {
  const [state, formAction] = useActionState(
    createUserAction,
    initialActionState,
  );

  return (
    <form action={formAction} noValidate className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field>
          <FieldLabel htmlFor="new-user-fullname">نام و نام خانوادگی</FieldLabel>
          <Input
            id="new-user-fullname"
            name="fullName"
            type="text"
            autoComplete="off"
            required
            disabled={disabled}
          />
        </Field>

        <Field>
          <FieldLabel htmlFor="new-user-email">ایمیل (نام کاربری)</FieldLabel>
          <Input
            id="new-user-email"
            name="email"
            type="email"
            dir="ltr"
            autoComplete="off"
            inputMode="email"
            required
            disabled={disabled}
            placeholder="name@example.com"
          />
        </Field>

        <Field>
          <FieldLabel htmlFor="new-user-password">رمز عبور اولیه</FieldLabel>
          <Input
            id="new-user-password"
            name="password"
            type="text"
            dir="ltr"
            autoComplete="off"
            required
            minLength={8}
            disabled={disabled}
            placeholder="حداقل ۸ کاراکتر"
          />
          <FieldDescription>
            این رمز را به کاربر بدهید تا بعداً آن را تغییر دهد.
          </FieldDescription>
        </Field>

        <Field>
          <FieldLabel htmlFor="new-user-role">نقش</FieldLabel>
          <NativeSelect
            id="new-user-role"
            name="role"
            defaultValue="staff"
            disabled={disabled}
            className="w-full"
          >
            {ROLES.map((role) => (
              <NativeSelectOption key={role} value={role}>
                {ROLE_LABELS[role]}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
      </div>

      <details className="rounded-lg border border-border bg-background px-3 py-2 text-xs text-muted">
        <summary className="cursor-pointer font-medium text-foreground">
          نقش‌ها چه دسترسی‌هایی دارند؟
        </summary>
        <ul className="mt-2 space-y-1">
          {ROLES.map((role) => (
            <li key={role}>
              <span className="font-medium text-foreground">{ROLE_LABELS[role]}:</span>{" "}
              {ROLE_DESCRIPTIONS[role]}
            </li>
          ))}
        </ul>
      </details>

      <FormError message={state.error} />

      <SubmitButton
        variant="default"
        size="lg"
        disabled={disabled}
        pendingText="در حال ساخت…"
      >
        <UserPlus aria-hidden className="h-4 w-4" />
        ساخت کاربر
      </SubmitButton>
    </form>
  );
}
