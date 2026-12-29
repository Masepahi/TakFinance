"use client";

import { useActionState } from "react";
import { Trash2 } from "lucide-react";
import { initialActionState } from "@/lib/action-state";
import { useActionToast } from "@/lib/client/action-toast";
import { SubmitButton } from "@/components/ui/submit-button";
import { removeRecipeItemAction } from "./actions";

/** حذف یک قلم از دستور پخت — نتیجه با toast اطلاع داده می‌شود. */
export function RecipeRemoveItemForm({
  id,
  productId,
}: {
  id: string;
  productId: string;
}) {
  const [state, formAction] = useActionState(removeRecipeItemAction, initialActionState);
  useActionToast(state);

  return (
    <form action={formAction}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="productId" value={productId} />
      <SubmitButton pendingText="در حال حذف…" variant="outline" size="sm">
        <Trash2 className="size-3.5" /> حذف
      </SubmitButton>
    </form>
  );
}
