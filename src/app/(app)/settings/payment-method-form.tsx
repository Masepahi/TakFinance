"use client";

import { useActionState } from "react";
import { Loader2, Plus } from "lucide-react";
import type { SettingsActionState } from "@/lib/auth/types";
import { createPaymentMethodAction } from "./actions";

/** فرم افزودن روش پرداخت جدید. */
export function PaymentMethodForm() {
  const [state, formAction, pending] = useActionState(
    createPaymentMethodAction,
    {} as SettingsActionState,
  );

  return (
    <form action={formAction} noValidate className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-1">
        <div>
          <label
            htmlFor="payment-name"
            className="mb-1.5 block text-sm font-medium text-foreground"
          >
            عنوان روش پرداخت
          </label>
          <input
            id="payment-name"
            name="name"
            type="text"
            required
            maxLength={40}
            placeholder="مثلاً کیف پول"
            className="w-full rounded-lg border border-border-strong bg-surface px-3 py-2 text-sm text-foreground placeholder:text-muted/60 focus:border-primary focus:outline-none"
          />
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
        className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-fg hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending ? (
          <Loader2 aria-hidden className="h-4 w-4 animate-spin" />
        ) : (
          <Plus aria-hidden className="h-4 w-4" />
        )}
        {pending ? "در حال افزودن…" : "افزودن روش پرداخت"}
      </button>
    </form>
  );
}
