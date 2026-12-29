import type { ReactNode } from "react";
import { cn } from "cn";

/**
 * ردیف «برچسب — مقدار» برای خلاصه‌ها (فاکتور، جزئیات پشتیبان، سبد خرید) —
 * جایگزین ~۵ کپی دستی `flex justify-between`.
 */
export function KeyValueRow({
  label,
  value,
  className,
  labelClassName,
  valueClassName,
}: {
  label: ReactNode;
  value: ReactNode;
  className?: string;
  labelClassName?: string;
  valueClassName?: string;
}) {
  return (
    <div className={cn("flex items-center justify-between gap-3", className)}>
      <span className={cn("text-xs text-muted", labelClassName)}>{label}</span>
      <span className={cn("text-xs font-medium tabular-nums", valueClassName)}>
        {value}
      </span>
    </div>
  );
}

/**
 * ردیف فشرده «نام × تعداد — مقدار» — جایگزین ۴ کپی دستی
 * `rounded border bg-background px-2 py-1` (مثلاً اقلام فاکتور).
 */
export function MiniRow({
  left,
  right,
  className,
}: {
  left: ReactNode;
  right: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex justify-between gap-2 rounded border border-border bg-background px-2 py-1 text-xs",
        className,
      )}
    >
      <span className="min-w-0 truncate">{left}</span>
      <span className="whitespace-nowrap tabular-nums">{right}</span>
    </div>
  );
}
