"use client";

import { useActionState } from "react";
import { Loader2, UserPlus } from "lucide-react";
import { ROLES, ROLE_DESCRIPTIONS, ROLE_LABELS } from "@/lib/auth/roles";
import type { UserActionState } from "@/lib/auth/types";
import { createUserAction } from "./actions";

const initialState: UserActionState = {};

/**
 * فرم ساخت کاربر جدید (فقط مدیر).
 * در صورت موفقیت، اکشن به صفحه کاربران با پیام موفقیت هدایت می‌کند؛
 * خطاها همان‌جا زیر فرم نمایش داده می‌شوند.
 */
export function CreateUserForm({ disabled }: { disabled: boolean }) {
  const [state, formAction, pending] = useActionState(
    createUserAction,
    initialState,
  );

  return (
    <form action={formAction} noValidate className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="new-user-fullname"
            className="mb-1.5 block text-sm font-medium text-foreground"
          >
            نام و نام خانوادگی
          </label>
          <input
            id="new-user-fullname"
            name="fullName"
            type="text"
            autoComplete="off"
            required
            disabled={disabled}
            className="w-full rounded-lg border border-border-strong bg-surface px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none disabled:bg-background"
          />
        </div>

        <div>
          <label
            htmlFor="new-user-email"
            className="mb-1.5 block text-sm font-medium text-foreground"
          >
            ایمیل (نام کاربری)
          </label>
          <input
            id="new-user-email"
            name="email"
            type="email"
            dir="ltr"
            autoComplete="off"
            inputMode="email"
            required
            disabled={disabled}
            placeholder="name@example.com"
            className="w-full rounded-lg border border-border-strong bg-surface px-3 py-2 text-sm text-foreground placeholder:text-muted/60 focus:border-primary focus:outline-none disabled:bg-background"
          />
        </div>

        <div>
          <label
            htmlFor="new-user-password"
            className="mb-1.5 block text-sm font-medium text-foreground"
          >
            رمز عبور اولیه
          </label>
          <input
            id="new-user-password"
            name="password"
            type="text"
            dir="ltr"
            autoComplete="off"
            required
            minLength={8}
            disabled={disabled}
            placeholder="حداقل ۸ کاراکتر"
            className="w-full rounded-lg border border-border-strong bg-surface px-3 py-2 text-sm text-foreground placeholder:text-muted/60 focus:border-primary focus:outline-none disabled:bg-background"
          />
          <p className="mt-1 text-[11px] text-muted">
            این رمز را به کاربر بدهید تا بعداً آن را تغییر دهد.
          </p>
        </div>

        <div>
          <label
            htmlFor="new-user-role"
            className="mb-1.5 block text-sm font-medium text-foreground"
          >
            نقش
          </label>
          <select
            id="new-user-role"
            name="role"
            defaultValue="cashier"
            disabled={disabled}
            className="w-full rounded-lg border border-border-strong bg-surface px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none disabled:bg-background"
          >
            {ROLES.map((role) => (
              <option key={role} value={role}>
                {ROLE_LABELS[role]}
              </option>
            ))}
          </select>
        </div>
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

      {state.error ? (
        <p
          role="alert"
          className="rounded-lg border border-danger/20 bg-danger-soft px-3 py-2 text-xs leading-5 text-danger"
        >
          {state.error}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={disabled || pending}
        className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-fg hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending ? (
          <Loader2 aria-hidden className="h-4 w-4 animate-spin" />
        ) : (
          <UserPlus aria-hidden className="h-4 w-4" />
        )}
        {pending ? "در حال ساخت…" : "ساخت کاربر"}
      </button>
    </form>
  );
}
