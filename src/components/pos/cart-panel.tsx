"use client";

import type { ReactNode } from "react";
import { ChevronDown, ChevronUp, ShoppingCart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatNumber, formatToman } from "@/lib/format/numbers";

/**
 * پوستهٔ سبد POS — نسخهٔ مشترک فرم سفارش و فرم خرید:
 *
 * - دسکتاپ: aside چسبان در ستون کنار (۳۶۰px).
 * - موبایل: شیت دستیِ پایین صفحه (نگه‌داشته‌شده به همین شکل در این فاز؛
 *   نه Sheet رادیکس) با دکمهٔ شناور بازکننده.
 * - محتوای سبد هم‌زمان در دو سطح رندر می‌شود؛ `children` تابعی است که
 *   `surface` می‌گیرد تا شناسهٔ کنترل‌ها (Checkbox/Label و…) در دو نسخه یکتا بماند.
 * - وقتی سبد خالی است هیچ‌کدام رندر نمی‌شود (مثل قبل).
 */
export function CartPanel({
  open,
  onOpenChange,
  title,
  count,
  total,
  children,
}: {
  /** باز بودن شیت موبایل */
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** «سبد سفارش» یا «سبد خرید» */
  title: string;
  /** تعداد اقلام سبد (جمع تعداد در سفارش، تعداد خطوط در خرید) */
  count: number;
  /** مبلغ نهایی سبد (تومان) */
  total: number;
  children: (surface: "desktop" | "mobile") => ReactNode;
}) {
  if (count === 0) return null;

  return (
    <>
      <aside className="hidden lg:block">
        <div className="sticky top-4 rounded-xl border border-border bg-surface p-3 shadow-card">
          <h3 className="mb-2 flex items-center justify-between text-sm font-bold">
            <span>{title}</span>
            <span className="text-xs font-normal text-muted">
              {formatNumber(count)} قلم · {formatToman(total)}
            </span>
          </h3>
          {children("desktop")}
        </div>
      </aside>

      <div className="fixed inset-x-0 bottom-16 z-30 px-3 lg:hidden">
        {open ? (
          <div className="max-h-[72vh] overflow-y-auto rounded-t-2xl border border-border bg-surface p-3 shadow-2xl">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-sm font-bold">
                {title} ({formatNumber(count)})
              </h3>
              <Button type="button" variant="outline" size="xs" onClick={() => onOpenChange(false)}>
                بستن <ChevronDown className="h-3.5 w-3.5" />
              </Button>
            </div>
            {children("mobile")}
          </div>
        ) : (
          /* دکمهٔ شناور موبایل — CTA اختصاصی POS؛ ارتفاع/عرض کامل خارج از variants استاندارد Button */
          <button
            type="button"
            onClick={() => onOpenChange(true)}
            className="flex w-full items-center justify-between rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-primary-fg shadow-xl"
          >
            <span className="flex items-center gap-2">
              <ShoppingCart className="h-4 w-4" />
              {title} ({formatNumber(count)})
            </span>
            <span className="flex items-center gap-2">
              {formatToman(total)} <ChevronUp className="h-4 w-4" />
            </span>
          </button>
        )}
      </div>
    </>
  );
}
