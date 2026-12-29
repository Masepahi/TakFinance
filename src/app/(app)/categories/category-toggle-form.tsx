"use client";

import { useActionState } from "react";
import { initialActionState } from "@/lib/action-state";
import { useActionToast } from "@/lib/client/action-toast";
import { SubmitButton } from "@/components/ui/submit-button";
import { toggleCategoryAction } from "./actions";

/** فرم فعال/غیرفعال‌سازی دسته‌بندی — نتیجه با toast اطلاع داده می‌شود. */
export function CategoryToggleForm({
  id,
  isActive,
}: {
  id: string;
  isActive: boolean;
}) {
  const [state, formAction] = useActionState(toggleCategoryAction, initialActionState);
  useActionToast(state);

  return (
    <form action={formAction}>
      <input type="hidden" name="id" value={id} />
      <SubmitButton pendingText="در حال تغییر…" variant="outline" size="sm">
        {isActive ? "غیرفعال‌سازی" : "فعال‌سازی"}
      </SubmitButton>
    </form>
  );
}
