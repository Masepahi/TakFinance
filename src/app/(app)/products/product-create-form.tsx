"use client";

import { useActionState } from "react";
import { Plus } from "lucide-react";
import { initialActionState } from "@/lib/action-state";
import { useActionToast } from "@/lib/client/action-toast";
import { Field, FieldLabel } from "@/components/ui/field";
import { FormError } from "@/components/ui/form-error";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { SubmitButton } from "@/components/ui/submit-button";
import { createProductAction } from "./actions";

export interface ProductCategoryOption {
  id: string;
  name: string;
}

/** فرم ساخت محصول جدید (فقط مدیر). */
export function ProductCreateForm({
  categories,
}: {
  categories: ProductCategoryOption[];
}) {
  const [state, formAction] = useActionState(createProductAction, initialActionState);
  useActionToast(state);

  return (
    <form action={formAction} className="space-y-3">
      <Field>
        <FieldLabel>نام محصول</FieldLabel>
        <Input name="name" required maxLength={100} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field>
          <FieldLabel>دسته‌بندی</FieldLabel>
          <NativeSelect name="categoryId" defaultValue="">
            <NativeSelectOption value="">بدون دسته</NativeSelectOption>
            {categories.map((c) => (
              <NativeSelectOption key={c.id} value={c.id}>{c.name}</NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
        <Field>
          <FieldLabel>قیمت فروش (تومان)</FieldLabel>
          <Input name="price" inputMode="decimal" required dir="ltr" />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field>
          <FieldLabel>اندازه (اختیاری)</FieldLabel>
          <Input name="sizeLabel" maxLength={40} placeholder="مثلاً بزرگ" />
        </Field>
        <div className="flex items-end gap-3 pb-2 text-xs">
          <label className="flex items-center gap-1.5"><input type="checkbox" name="isActive" defaultChecked className="accent-[var(--color-primary)]" /> فعال</label>
          <label className="flex items-center gap-1.5"><input type="checkbox" name="isSeasonal" className="accent-[var(--color-primary)]" /> فصلی</label>
        </div>
      </div>
      <Field>
        <FieldLabel>توضیحات (اختیاری)</FieldLabel>
        <Input name="description" maxLength={300} />
      </Field>
      <FormError message={state.error} />
      <SubmitButton pendingText="در حال افزودن…" size="sm"><Plus className="size-4" /> افزودن محصول</SubmitButton>
    </form>
  );
}
