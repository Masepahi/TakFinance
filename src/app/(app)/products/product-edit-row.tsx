"use client";

import { useActionState } from "react";
import { initialActionState } from "@/lib/action-state";
import { useActionToast } from "@/lib/client/action-toast";
import { FormError } from "@/components/ui/form-error";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { SubmitButton } from "@/components/ui/submit-button";
import { updateProductAction } from "./actions";
import type { ProductCategoryOption } from "./product-create-form";

export interface ProductEditData {
  id: string;
  category_id: string | null;
  name: string;
  description: string | null;
  price: number;
  size_label: string | null;
  is_active: boolean;
  is_seasonal: boolean;
}

/** فرم ویرایش محصول داخل ردیف فهرست (بازشونده با `<details>`). */
export function ProductEditRow({
  product,
  categories,
}: {
  product: ProductEditData;
  categories: ProductCategoryOption[];
}) {
  const [state, formAction] = useActionState(updateProductAction, initialActionState);
  useActionToast(state);

  return (
    <form action={formAction} className="mt-2 w-64 space-y-2 rounded-lg border border-border bg-background p-3">
      <input type="hidden" name="id" value={product.id} />
      <Input name="name" defaultValue={product.name} required aria-label="نام" />
      <NativeSelect name="categoryId" defaultValue={product.category_id ?? ""} aria-label="دسته">
        <NativeSelectOption value="">بدون دسته</NativeSelectOption>
        {categories.map((c) => (
          <NativeSelectOption key={c.id} value={c.id}>{c.name}</NativeSelectOption>
        ))}
      </NativeSelect>
      <Input name="price" defaultValue={product.price} dir="ltr" aria-label="قیمت" />
      <Input name="sizeLabel" defaultValue={product.size_label ?? ""} placeholder="اندازه" aria-label="اندازه" />
      <Input name="description" defaultValue={product.description ?? ""} placeholder="توضیحات" aria-label="توضیحات" />
      <div className="flex gap-3 text-xs">
        <Label className="flex items-center gap-1 font-normal"><input type="checkbox" name="isActive" defaultChecked={product.is_active} className="accent-[var(--color-primary)]" /> فعال</Label>
        <Label className="flex items-center gap-1 font-normal"><input type="checkbox" name="isSeasonal" defaultChecked={product.is_seasonal} className="accent-[var(--color-primary)]" /> فصلی</Label>
      </div>
      <FormError message={state.error} />
      <SubmitButton pendingText="در حال ذخیره…" size="sm">ذخیره</SubmitButton>
    </form>
  );
}
