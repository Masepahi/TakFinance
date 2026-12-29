"use client";

import type { ReactNode } from "react";
import { cn } from "cn";

/**
 * شبکهٔ کاشی محصولات/اقلام خرید در POS — نسخهٔ مشترک فرم سفارش و فرم خرید.
 *
 * - کلیک روی کاشی = افزودن به سبد (`onSelect`).
 * - نشان تعداد انتخاب‌شده (pill) روی گوشهٔ کاشی برای اقلام موجود در سبد؛
 *   متن نشان با `selectedLabel` ساخته می‌شود (سفارش: عدد، خرید: مقدار + واحد).
 * - خط دوم کاشی (قیمت یا «واحد پایه · میانگین بها») با `footer` تأمین می‌شود.
 */
export function ProductGrid<T extends { id: string; name: string }>({
  items,
  selectedQty,
  selectedLabel,
  onSelect,
  footer,
  emptyMessage,
  className,
  itemClassName = "min-h-[70px]",
}: {
  items: readonly T[];
  /** جمع تعداد انتخاب‌شدهٔ هر قلم در سبد — کلید = شناسهٔ قلم */
  selectedQty: ReadonlyMap<string, number>;
  /** متن نشان تعداد (مثلاً «۲» یا «۱٫۵ کیلوگرم») */
  selectedLabel: (item: T, quantity: number) => string;
  onSelect: (item: T) => void;
  /** خط دوم کاشی — استایل و محتوا را فراخواننده تعیین می‌کند */
  footer: (item: T) => ReactNode;
  /** پیام وقتی هیچ کاشی‌ای برای نمایش نیست (col-span-full) */
  emptyMessage: string;
  className?: string;
  /** ارتفاع کاشی: 70px سفارش (پیش‌فرض)، 64px خرید */
  itemClassName?: string;
}) {
  return (
    <div className={cn("grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4", className)}>
      {items.map((item) => {
        const qty = selectedQty.get(item.id) ?? 0;
        const selected = qty > 0;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelect(item)}
            className={cn(
              "relative flex flex-col items-start justify-between gap-1 rounded-xl border p-3 text-start shadow-card transition-colors active:scale-[0.99]",
              itemClassName,
              selected
                ? "border-primary bg-primary-soft ring-1 ring-primary/40"
                : "border-border bg-surface hover:border-primary hover:bg-primary-soft",
            )}
          >
            {selected ? (
              <span className="absolute top-1.5 end-1.5 rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-bold leading-4 text-primary-fg">
                {selectedLabel(item, qty)}
              </span>
            ) : null}
            <span className="line-clamp-2 pe-9 text-sm font-semibold text-foreground">{item.name}</span>
            {footer(item)}
          </button>
        );
      })}
      {items.length === 0 ? (
        <p className="col-span-full rounded-lg border border-dashed border-border p-6 text-center text-xs text-muted">
          {emptyMessage}
        </p>
      ) : null}
    </div>
  );
}
