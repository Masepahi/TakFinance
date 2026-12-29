"use client";

import { useEffect } from "react";
import { Loader2, Search, X } from "lucide-react";

const inputCls =
  "w-full rounded-lg border border-border-strong bg-surface px-2.5 py-1.5 text-sm text-foreground focus:border-primary focus:outline-none";

/**
 * جست‌وجوی زنده با Debounce (پیش‌فرض ۲۵۰ میلی‌ثانیه).
 *
 * - تایپ بلافاصله در ورودی نمایش داده می‌شود؛ مقدار «committed» پس از توقف
 *   تایپ به والد اعلام می‌شود (بدون Enter و بدون Reload و بدون درخواست شبکه —
 *   فیلتر در همان کلاینت روی دادهٔ دریافتی انجام می‌شود).
 * - تا زمان اعمال debounce نشانگر «در حال جست‌وجو…» واقعی نمایش داده می‌شود.
 * - پاک‌کردن متن بلافاصله همهٔ موارد را برمی‌گرداند.
 */
export function DebouncedSearchInput({
  value,
  committed,
  onChange,
  onCommit,
  placeholder = "جست‌وجو…",
  label,
  delay = 250,
  className = "",
}: {
  /** متن فوری ورودی */
  value: string;
  /** مقدار اعمال‌شده (پس از debounce) */
  committed: string;
  onChange: (text: string) => void;
  onCommit: (text: string) => void;
  placeholder?: string;
  label?: string;
  delay?: number;
  className?: string;
}) {
  const searching = value !== committed;

  useEffect(() => {
    const timer = setTimeout(() => onCommit(value), delay);
    return () => clearTimeout(timer);
  }, [value, onCommit, delay]);

  return (
    <div className={className}>
      {label ? (
        <span className="mb-1 block text-xs font-medium text-foreground">{label}</span>
      ) : null}
      <div className="relative">
        {value ? (
          <button
            type="button"
            aria-label="پاک کردن جست‌وجو"
            onClick={() => {
              onChange("");
              onCommit("");
            }}
            className="absolute end-1.5 top-1/2 -translate-y-1/2 rounded p-1 text-muted hover:text-foreground"
          >
            <X aria-hidden className="h-3.5 w-3.5" />
          </button>
        ) : (
          <Search
            aria-hidden
            className="pointer-events-none absolute end-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
          />
        )}
        <input
          type="search"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          aria-label={label ?? placeholder}
          className={`${inputCls} pe-8`}
        />
        <span
          aria-live="polite"
          className="pointer-events-none absolute start-0 top-full mt-1 flex items-center gap-1 text-[11px] text-muted"
        >
          {searching ? (
            <>
              <Loader2 aria-hidden className="h-3 w-3 animate-spin" /> در حال جست‌وجو…
            </>
          ) : null}
        </span>
      </div>
    </div>
  );
}
