"use client";

import { ChipGroup } from "@/components/ui/chip-group";

/**
 * چیپ‌های دسته‌بندی POS (فرم سفارش و فرم خرید) — روی ChipGroup مشترک
 * با اندازهٔ md و حالت فعال استاندارد (جایگزین چیپ‌های دستی پراکنده).
 */
export function CategoryChips<T extends string>({
  options,
  value,
  onValueChange,
  ariaLabel,
  className,
}: {
  options: ReadonlyArray<{ value: T; label: string }>;
  /** مقدار فعال؛ null = هیچ چیپی فعال نیست */
  value: T | null;
  onValueChange: (value: T) => void;
  ariaLabel?: string;
  className?: string;
}) {
  return (
    <ChipGroup
      options={options}
      value={value}
      onValueChange={onValueChange}
      size="md"
      ariaLabel={ariaLabel}
      className={className}
    />
  );
}
