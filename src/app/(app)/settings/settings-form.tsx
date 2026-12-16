"use client";

import { useActionState } from "react";
import { Loader2, Save } from "lucide-react";
import type { SettingsActionState } from "@/lib/auth/types";
import { updateSettingsAction } from "./actions";

/**
 * فرم اطلاعات پایه کافه. مقادیر اولیه از سرور می‌آیند و ذخیره با Server Action
 * انجام می‌شود؛ در صورت موفقیت صفحه با پیام تأیید دوباره بارگذاری می‌شود.
 */
export function SettingsForm({
  cafeName,
  lowStockAlert,
}: {
  cafeName: string;
  lowStockAlert: boolean;
}) {
  const [state, formAction, pending] = useActionState(
    updateSettingsAction,
    {} as SettingsActionState,
  );

  return (
    <form action={formAction} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="settings-cafe-name"
            className="mb-1.5 block text-sm font-medium text-foreground"
          >
            نام کافه
          </label>
          <input
            id="settings-cafe-name"
            name="cafeName"
            type="text"
            required
            defaultValue={cafeName}
            maxLength={80}
            className="w-full rounded-lg border border-border-strong bg-surface px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor="settings-timezone"
            className="mb-1.5 block text-sm font-medium text-foreground"
          >
            منطقه زمانی گزارش‌ها
          </label>
          <input
            id="settings-timezone"
            type="text"
            dir="ltr"
            value="Asia/Tehran"
            readOnly
            aria-describedby="settings-timezone-hint"
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-muted"
          />
          <p id="settings-timezone-hint" className="mt-1 text-[11px] text-muted">
            ثابت روی وقت تهران؛ مرز روز و تاریخ جلالی بر همین اساس محاسبه می‌شود.
          </p>
        </div>
      </div>

      <label className="flex items-start gap-2.5 rounded-lg border border-border bg-background px-3 py-2.5">
        <input
          type="checkbox"
          name="lowStockAlert"
          defaultChecked={lowStockAlert}
          className="mt-0.5 h-4 w-4 accent-[var(--color-primary)]"
        />
        <span>
          <span className="block text-sm font-medium text-foreground">
            فعال بودن اعلان کمبود موجودی
          </span>
          <span className="mt-0.5 block text-xs text-muted">
            وقتی موجودی یک ماده به حد هشدار برسد، در داشبورد و انبار هشدار نشان داده می‌شود.
          </span>
        </span>
      </label>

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
          <Save aria-hidden className="h-4 w-4" />
        )}
        {pending ? "در حال ذخیره…" : "ذخیره تنظیمات"}
      </button>
    </form>
  );
}
