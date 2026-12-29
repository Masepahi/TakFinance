"use client";

import { useActionState } from "react";
import { Plus } from "lucide-react";
import { initialActionState } from "@/lib/action-state";
import { useActionToast } from "@/lib/client/action-toast";
import { Field, FieldLabel } from "@/components/ui/field";
import { FormError } from "@/components/ui/form-error";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { createCategoryAction } from "./actions";

/** فرم ساخت دسته‌بندی جدید (فقط مدیر). */
export function CategoryCreateForm() {
  const [state, formAction] = useActionState(createCategoryAction, initialActionState);
  useActionToast(state);

  return (
    <form action={formAction} className="space-y-2.5">
      <Field className="text-xs">
        <FieldLabel>نام دسته</FieldLabel>
        <Input name="name" required maxLength={60} placeholder="مثلاً قهوه‌های گرم" />
      </Field>
      <Field className="text-xs">
        <FieldLabel>توضیح (اختیاری)</FieldLabel>
        <Input name="description" maxLength={200} />
      </Field>
      <Field className="text-xs">
        <FieldLabel>ترتیب نمایش</FieldLabel>
        <Input name="sortOrder" dir="ltr" inputMode="numeric" placeholder="مثلاً 10" />
      </Field>
      <FormError message={state.error} />
      <SubmitButton pendingText="در حال افزودن…" size="sm"><Plus className="size-4" /> افزودن دسته</SubmitButton>
    </form>
  );
}
