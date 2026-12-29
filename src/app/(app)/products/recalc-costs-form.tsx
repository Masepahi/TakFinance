"use client";

import { useActionState } from "react";
import { RefreshCcw } from "lucide-react";
import { initialActionState } from "@/lib/action-state";
import { useActionToast } from "@/lib/client/action-toast";
import { SubmitButton } from "@/components/ui/submit-button";
import { recalcCostsAction } from "./actions";

/** دکمه بازمحاسبه بهای تمام‌شده همه محصولات. */
export function RecalcCostsForm() {
  const [state, formAction] = useActionState(recalcCostsAction, initialActionState);
  useActionToast(state);

  return (
    <form action={formAction}>
      <SubmitButton pendingText="در حال بازمحاسبه…" variant="outline" size="sm">
        <RefreshCcw className="size-4" /> بازمحاسبه بهای تمام‌شده
      </SubmitButton>
    </form>
  );
}
