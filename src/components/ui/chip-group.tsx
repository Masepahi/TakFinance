"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";

const chipVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-full border font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      active: {
        true: "border-primary bg-primary text-primary-fg",
        false:
          "border-border bg-surface text-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground",
      },
      size: {
        md: "px-3 py-1.5 text-xs",
        sm: "rounded-md px-2 py-1 text-xs",
        lg: "rounded-lg px-2 py-2 text-xs",
      },
    },
    defaultVariants: {
      active: false,
      size: "md",
    },
  },
)

/**
 * گروه چیپ/سگمنت — جایگزین ۳ ورژن واگرای دستی (چیپ دسته‌بندی POS،
 * سوییچر دوره مالی، حالت تخفیف/پرداخت سفارش).
 */
export function ChipGroup<T extends string>({
  options,
  value,
  onValueChange,
  size,
  className,
  ariaLabel,
}: {
  options: ReadonlyArray<{ value: T; label: ReactNode; disabled?: boolean }>;
  value: T | null;
  onValueChange?: (value: T) => void;
  size?: VariantProps<typeof chipVariants>["size"];
  className?: string;
  ariaLabel?: string;
}) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cn("flex flex-wrap items-center gap-1.5", className)}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            disabled={option.disabled}
            onClick={() => onValueChange?.(option.value)}
            className={chipVariants({ active, size })}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

/** نسخه Link چیپ برای استفاده در Server Component (مثل سوییچر دوره مالی). */
export function ChipLink({
  href,
  active = false,
  size,
  className,
  children,
  ...props
}: React.ComponentProps<typeof Link> &
  VariantProps<typeof chipVariants> & { children: ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={chipVariants({ active, size, className })}
      {...props}
    >
      {children}
    </Link>
  );
}
