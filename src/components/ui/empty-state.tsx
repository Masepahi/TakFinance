import type { ReactNode } from "react";
import { cn } from "cn";

/**
 * حالت خالی لیست/کارت — جایگزین ~۱۸ کپی دستی «… ثبت نشده است»
 * با سایزها و پدینگ‌های متفاوت.
 */
export function EmptyState({
  children,
  icon,
  className,
}: {
  children: ReactNode;
  icon?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-1.5 rounded-lg py-6 text-center text-xs text-muted",
        className,
      )}
    >
      {icon ? (
        <span className="text-muted/70 [&_svg:not([class*='size-'])]:size-5">
          {icon}
        </span>
      ) : null}
      {children}
    </div>
  );
}
