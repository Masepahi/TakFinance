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
import { createIngredientAction } from "./actions";

/** فرم ثبت ماده اولیه جدید (فقط مدیر) — دسته‌های موجود به‌صورت datalist پیشنهاد می‌شوند. */
export function IngredientCreateForm({ categories }: { categories: string[] }) {
  const [state, formAction] = useActionState(createIngredientAction, initialActionState);
  useActionToast(state);

  return (
    <form action={formAction} className="space-y-2.5">
      <Field className="text-xs">
        <FieldLabel>نام ماده</FieldLabel>
        <Input name="name" required maxLength={80} placeholder="مثلاً شیر کم‌چرب" />
      </Field>
      <Field className="text-xs">
        <FieldLabel>دسته‌بندی</FieldLabel>
        <Input name="category" list="ingredient-categories" maxLength={40} placeholder="مثلاً لبنیات" />
        <datalist id="ingredient-categories">
          {categories.map((c) => <option key={c} value={c} />)}
        </datalist>
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field className="text-xs">
          <FieldLabel>واحد پایه</FieldLabel>
          <NativeSelect name="unit" defaultValue="g">
            <NativeSelectOption value="g">گرم</NativeSelectOption>
            <NativeSelectOption value="ml">میلی‌لیتر</NativeSelectOption>
            <NativeSelectOption value="unit">عدد</NativeSelectOption>
          </NativeSelect>
        </Field>
        <Field className="text-xs">
          <FieldLabel>حد هشدار</FieldLabel>
          <Input name="threshold" dir="ltr" inputMode="decimal" placeholder="مثلاً 500" />
        </Field>
      </div>
      <FormError message={state.error} />
      <SubmitButton pendingText="در حال افزودن…" size="sm"><Plus className="size-4" /> افزودن ماده</SubmitButton>
    </form>
  );
}
