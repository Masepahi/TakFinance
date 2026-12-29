"use client";

import type { ReactNode } from "react";
import { Minus, Plus } from "lucide-react";

/**
 * جفت دکمهٔ +/− سبد POS — پیکسل‌به‌پیکسل یکسان در فرم سفارش و فرم خرید.
 * عدد وسط اختیاری است (فرم سفارش نشان می‌دهد، فرم خرید نشان نمی‌دهد).
 */
export function QtyStepper({
  onDecrement,
  onIncrement,
  children,
}: {
  onDecrement: () => void;
  onIncrement: () => void;
  /** نمایش تعداد بین دو دکمه */
  children?: ReactNode;
}) {
  return (
    <>
      <button
        type="button"
        aria-label="کاهش تعداد"
        onClick={onDecrement}
        className="rounded-md border border-border bg-surface p-1.5 text-muted hover:text-foreground"
      >
        <Minus className="h-3.5 w-3.5" />
      </button>
      {children ? <span className="w-6 text-center text-sm font-semibold">{children}</span> : null}
      <button
        type="button"
        aria-label="افزایش تعداد"
        onClick={onIncrement}
        className="rounded-md border border-border bg-surface p-1.5 text-muted hover:text-foreground"
      >
        <Plus className="h-3.5 w-3.5" />
      </button>
    </>
  );
}
