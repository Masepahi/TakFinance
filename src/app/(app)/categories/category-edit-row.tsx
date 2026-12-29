"use client";

import { useActionState } from "react";
import { initialActionState } from "@/lib/action-state";
import { useActionToast } from "@/lib/client/action-toast";
import { FormError } from "@/components/ui/form-error";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SubmitButton } from "@/components/ui/submit-button";
import { updateCategoryAction } from "./actions";

export interface CategoryEditData {
  id: string;
  name: string;
  description: string | null;
  sort_order: number;
}

/** فرم ویرایش دسته‌بندی داخل ردیف فهرست (بازشونده با `<details>`). */
export function CategoryEditRow({ category }: { category: CategoryEditData }) {
  const [state, formAction] = useActionState(updateCategoryAction, initialActionState);
  useActionToast(state);

  return (
    <form action={formAction} className="mt-2 flex flex-wrap items-end gap-2 rounded-lg border border-border bg-background p-2.5">
      <input type="hidden" name="id" value={category.id} />
      <Label className="text-[11px] font-normal">
        <span className="mb-1 block">نام</span>
        <Input name="name" defaultValue={category.name} required className="w-44" />
      </Label>
      <Label className="text-[11px] font-normal">
        <span className="mb-1 block">توضیح</span>
        <Input name="description" defaultValue={category.description ?? ""} className="w-56" />
      </Label>
      <Label className="text-[11px] font-normal">
        <span className="mb-1 block">ترتیب</span>
        <Input name="sortOrder" defaultValue={category.sort_order} dir="ltr" inputMode="numeric" className="w-20" />
      </Label>
      <FormError message={state.error} className="w-full" />
      <SubmitButton pendingText="در حال ذخیره…" variant="outline" size="sm">ذخیره</SubmitButton>
    </form>
  );
}
