"use client";

import { useActionState } from "react";
import type { ReactNode } from "react";
import { initialActionState, type ActionState } from "@/lib/action-state";
import { useActionToast } from "@/lib/client/action-toast";

/**
 * فرم با feedback از طریق toast — نسخهٔ محلی ویژگی تنظیمات.
 *
 * محتوای فرم (دکمهٔ ارسال و ورودی‌ها) به‌صورت children از سرور می‌آید و فقط
 * پوستهٔ فرم در کلاینت است تا `useActionState` + `useActionToast` را داشته
 * باشد. دکمه‌ها داخل children از SubmitButton استفاده می‌کنند و وضعیت pending
 * را از همین فرم می‌خوانند.
 *
 * (اشتراک‌گذاری این پوسته بین ویژگی‌ها نیازمند ارتقا به src/components/ui است.)
 */
export function SettingsActionForm({
  action,
  children,
  className,
}: {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  children: ReactNode;
  className?: string;
}) {
  const [state, formAction] = useActionState(action, initialActionState);
  useActionToast(state);

  return (
    <form action={formAction} className={className}>
      {children}
    </form>
  );
}
