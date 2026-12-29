"use client";

import { useId, useState } from "react";
import { toEnDigits } from "@/lib/format/digits";
import {
  gregorianKeyToJalaliInput,
  jalaliInputToGregorianKey,
  parseJalaliInput,
  todayJalaliInput,
} from "@/lib/date/jalali-form";

/**
 * ورودی تاریخ شمسی با اعتبارسنجی زنده.
 *
 * - نمایش و ورودی: «۱۴۰۵/۰۹/۲۶» (ارقام فارسی یا لاتین، جداکننده / یا -)
 * - مقدار ارسالی به سرور: کلید میلادی «yyyy-mm-dd» در فیلد پنهان `name`
 * - اگر ورودی نامعتبر باشد، پیام فارسی نمایش داده می‌شود و فرم قابل ارسال نیست
 *   (دکمه submit داخل فرم با `formNoValidate` نیست؛ از required استفاده می‌کنیم).
 */
export function JalaliDateInput({
  name,
  defaultValue,
  label,
  ariaLabel,
  required = true,
  placeholder = "۱۴۰۵/۰۹/۲۶",
  onKeyChange,
}: {
  /** نام فیلد میلادی که به سرور ارسال می‌شود */
  name: string;
  /** کلید میلادی پیش‌فرض (yyyy-mm-dd)؛ خالی = امروز */
  defaultValue?: string | null;
  label?: string;
  /** نام دسترس‌پذیری وقتی لیبل نمایشی نداریم */
  ariaLabel?: string;
  required?: boolean;
  placeholder?: string;
  /** کلید میلادی معتبر جدید (یا null اگر ورودی نامعتبر شد) */
  onKeyChange?: (key: string | null) => void;
}) {
  const id = useId();
  const initial = defaultValue
    ? gregorianKeyToJalaliInput(defaultValue) ?? todayJalaliInput()
    : todayJalaliInput();
  const [text, setText] = useState(initial);

  const parsed = parseJalaliInput(text);
  const gregorianKey = parsed ? jalaliInputToGregorianKey(text) : null;
  const valid = gregorianKey !== null;

  return (
    <label className="block text-xs" htmlFor={id}>
      {label ? <span className="mb-1 block font-medium text-foreground">{label}</span> : null}
      <input
        id={id}
        name={`${name}_display`}
        dir="ltr"
        inputMode="numeric"
        autoComplete="off"
        value={text}
        required={required}
        aria-invalid={!valid}
        aria-label={label ?? ariaLabel ?? placeholder}
        aria-describedby={valid ? undefined : `${id}-error`}
        onChange={(event) => {
          const next = toEnDigits(event.target.value);
          setText(next);
          const parsedNext = parseJalaliInput(next);
          onKeyChange?.(parsedNext ? jalaliInputToGregorianKey(next) : null);
        }}
        placeholder={placeholder}
        className="w-full rounded-lg border border-border-strong bg-surface px-2.5 py-1.5 text-sm text-foreground focus:border-primary focus:outline-none"
      />
      {/* مقدار میلادی استاندارد برای سرور */}
      <input type="hidden" name={name} value={gregorianKey ?? ""} />
      {!valid ? (
        <span id={`${id}-error`} className="mt-1 block text-[11px] text-danger">
          تاریخ شمسی را مانند ۱۴۰۵/۰۹/۲۶ وارد کنید.
        </span>
      ) : null}
    </label>
  );
}
