"use client";

import { useActionState, type ReactNode } from "react";
import { initialActionState, type ActionState } from "@/lib/action-state";
import { useActionToast } from "@/lib/client/action-toast";

/**
 * پوستهٔ مشترک فرم‌های ردیفی/تک‌دکمه‌ای با feedback از طریق toast (sonner).
 *
 * محتوای فرم (دکمهٔ ارسال و ورودی‌ها) به‌صورت children از Server Component
 * می‌آید و فقط پوستهٔ فرم در کلاینت است تا `useActionState` + `useActionToast`
 * را داشته باشد. دکمه‌های داخل children باید SubmitButton باشند تا pending
 * واقعی از همین فرم خوانده شود.
 *
 * جایگزین پوسته‌های تکراری user-row-form / settings-action-form / backup-action-form.
 */
export function ActionToastForm({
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
