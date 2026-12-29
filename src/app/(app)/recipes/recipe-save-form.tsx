"use client";

import { useActionState } from "react";
import { initialActionState } from "@/lib/action-state";
import { useActionToast } from "@/lib/client/action-toast";
import { Field, FieldLabel } from "@/components/ui/field";
import { FormError } from "@/components/ui/form-error";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { saveRecipeAction } from "./actions";

/** فرم ذخیره دستور پخت (مقدار خروجی و یادداشت) برای محصول انتخاب‌شده. */
export function RecipeSaveForm({
  productId,
  yieldQuantity,
  notes,
}: {
  productId: string;
  yieldQuantity: number;
  notes: string | null;
}) {
  const [state, formAction] = useActionState(saveRecipeAction, initialActionState);
  useActionToast(state);

  return (
    <form action={formAction} className="flex flex-wrap items-end gap-3 rounded-lg border border-border bg-background p-3">
      <input type="hidden" name="productId" value={productId} />
      <Field className="text-xs w-32">
        <FieldLabel>مقدار خروجی دستور (مثلاً ۱ لیتر)</FieldLabel>
        <Input name="yieldQuantity" defaultValue={yieldQuantity} dir="ltr" inputMode="decimal" />
      </Field>
      <Field className="text-xs min-w-[200px] flex-1">
        <FieldLabel>یادداشت</FieldLabel>
        <Input name="notes" defaultValue={notes ?? ""} />
      </Field>
      <FormError message={state.error} className="w-full" />
      <SubmitButton pendingText="در حال ذخیره…" size="sm">ذخیره دستور</SubmitButton>
    </form>
  );
}
