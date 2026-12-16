"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Loader2, LogIn } from "lucide-react";
import { signInAction } from "@/lib/auth/actions";
import type { SignInState } from "@/lib/auth/types";

const initialState: SignInState = {};

export function LoginForm() {
  const [state, formAction, pending] = useActionState(signInAction, initialState);

  return (
    <form
      action={formAction}
      noValidate
      className="rounded-xl border border-border bg-surface p-5 shadow-card"
    >
      <div className="space-y-4">
        <div>
          <label
            htmlFor="login-email"
            className="mb-1.5 block text-sm font-medium text-foreground"
          >
            ایمیل
          </label>
          <input
            id="login-email"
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

        <div>
          <label
            htmlFor="login-password"
            className="mb-1.5 block text-sm font-medium text-foreground"
          >
            رمز عبور
          </label>
          <input
            id="login-password"
            name="password"
            type="password"
            dir="ltr"
            autoComplete="current-password"
            required
            className="w-full rounded-lg border border-border-strong bg-surface px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none"
          />
          <div className="mt-1.5 text-end">
            <Link href="/forgot-password" className="text-xs font-medium text-primary hover:underline">
              رمز عبور را فراموش کرده‌اید؟
            </Link>
          </div>
        </div>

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
          disabled={pending}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-fg hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-60"
        >
          {pending ? (
            <Loader2 aria-hidden className="h-4 w-4 animate-spin" />
          ) : (
            <LogIn aria-hidden className="h-4 w-4" />
          )}
          {pending ? "در حال ورود…" : "ورود به سیستم"}
        </button>
      </div>
    </form>
  );
}
