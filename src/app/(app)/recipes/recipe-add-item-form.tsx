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
import { addRecipeItemAction } from "./actions";

export interface RecipeIngredientOption {
  id: string;
  name: string;
  unit: string;
}

const UNIT_LABELS: Record<string, string> = { g: "گرم", ml: "میلی‌لیتر", unit: "عدد" };

/** فرم افزودن ماده اولیه به دستور پخت محصول انتخاب‌شده. */
export function RecipeAddItemForm({
  productId,
  ingredients,
}: {
  productId: string;
  ingredients: RecipeIngredientOption[];
}) {
  const [state, formAction] = useActionState(addRecipeItemAction, initialActionState);
  useActionToast(state);

  return (
    <form action={formAction} className="flex flex-wrap items-end gap-2 rounded-lg border border-border bg-background p-3">
      <input type="hidden" name="productId" value={productId} />
      <Field className="text-xs min-w-[180px] flex-1">
        <FieldLabel>ماده اولیه</FieldLabel>
        <NativeSelect name="ingredientId" required>
          {ingredients.map((i) => (
            <NativeSelectOption key={i.id} value={i.id}>
              {i.name} ({UNIT_LABELS[i.unit] ?? i.unit})
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Field>
      <Field className="text-xs w-32">
        <FieldLabel>مقدار (به واحد پایه)</FieldLabel>
        <Input name="quantity" required dir="ltr" inputMode="decimal" />
      </Field>
      <FormError message={state.error} className="w-full" />
      <SubmitButton pendingText="در حال افزودن…" size="sm"><Plus className="size-4" /> افزودن</SubmitButton>
    </form>
  );
}
