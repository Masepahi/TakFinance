"use client";

import Link from "next/link";
import { useActionState } from "react";
import { CircleCheck, Loader2, Mail } from "lucide-react";
import { requestPasswordResetAction } from "@/lib/auth/actions";
import type { PasswordResetRequestState } from "@/lib/auth/types";

const initialState: PasswordResetRequestState = {};

export function ForgotPasswordForm() {
  const [state, formAction, pending] = useActionState(requestPasswordResetAction, initialState);

  return (
    <div className="rounded-xl border border-border bg-surface p-5 shadow-card">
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
          <Link href="/login" className="inline-flex rounded-lg bg-primary px-4 py-2 text-xs font-medium text-primary-fg hover:bg-primary-hover">بازگشت به ورود</Link>
        </div>
      ) : (
        <form action={formAction} noValidate className="space-y-4">
          <div>
            <label htmlFor="forgot-email" className="mb-1.5 block text-sm font-medium text-foreground">ایمیل</label>
            <input
              id="forgot-email"
              name="email"
              type="email"
              dir="ltr"
              autoComplete="email"
              inputMode="email"
              required
              placeholder="name@example.com"
              className="w-full rounded-lg border border-border-strong bg-surface px-3 py-2 text-sm text-foreground placeholder:text-muted/60 focus:border-primary focus:outline-none"
            />
          </div>
          {state.error ? (
            <p role="alert" className="rounded-lg border border-danger/20 bg-danger-soft px-3 py-2 text-xs leading-5 text-danger">{state.error}</p>
          ) : null}
          <button type="submit" disabled={pending} className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-fg hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-60">
            {pending ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : <Mail aria-hidden className="h-4 w-4" />}
            {pending ? "در حال ارسال…" : "ارسال لینک بازیابی"}
          </button>
        </form>
      )}
    </div>
  );
}
