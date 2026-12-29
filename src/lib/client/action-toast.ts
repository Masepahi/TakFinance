"use client";

import { useEffect, useRef } from "react";
import { toast } from "sonner";
import type { ActionState } from "@/lib/action-state";

/**
 * نمایش موفقیت/خطای نتیجهٔ Server Action با toast (sonner).
 * با هر تغییر state، یک بار toast می‌سازد؛ در mount اولیه (state خالی) چیزی نشان نمی‌دهد.
 *
 * استفاده: `useActionToast(state, { success: "ذخیره شد", error: "خطا" })` —
 * اگر پیام داخل خود state باشد، labels اختیاری است.
 */
export function useActionToast(
  state: ActionState,
  labels?: { success?: string; error?: string },
) {
  const shown = useRef<ActionState | null>(null);

  useEffect(() => {
    if (shown.current === state) return;
    shown.current = state;
    if (state.success) {
      toast.success(labels?.success ?? state.success);
    }
    if (state.error) {
      toast.error(labels?.error ?? state.error);
    }
  }, [state, labels?.success, labels?.error]);
}
