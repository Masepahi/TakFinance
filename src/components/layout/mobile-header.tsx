import type { ReactNode } from "react";
import { BrandMark } from "./brand";

/**
 * هدر بالای موبایل و تبلت (زیر عرض `lg`).
 * کامپوننت سمت سرور است و `badge` (تاریخ امروز) را از layout می‌گیرد.
 */
export function MobileHeader({ badge }: { badge?: ReactNode }) {
  return (
    <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-border bg-surface px-4 lg:hidden">
      <BrandMark />
      {badge ? <div className="min-w-0 truncate">{badge}</div> : null}
    </header>
  );
}
