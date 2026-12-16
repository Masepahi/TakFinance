/**
 * قالب‌بندی اعداد و مبالغ مالی برای رابط فارسی.
 *
 * قواعد پروژه:
 *  - پول با «تومان» نمایش داده می‌شود (پیش‌فرض).
 *  - هرگز از اعداد اعشاری شناور (float) برای محاسبات پولی استفاده نمی‌شود؛
 *    این تابع فقط برای «نمایش» است و ورودی باید عدد صحیح تومان یا رشته اعشاری دقیق باشد.
 */

import { toFaDigits } from "./digits";

export type DigitStyle = "fa" | "en";

const faNumber = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 0 });
const enNumber = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const faNumberDecimal = new Intl.NumberFormat("fa-IR", {
  maximumFractionDigits: 2,
});
const enNumberDecimal = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 2,
});
const faPercent = new Intl.NumberFormat("fa-IR", {
  style: "percent",
  maximumFractionDigits: 1,
});
const enPercent = new Intl.NumberFormat("en-US", {
  style: "percent",
  maximumFractionDigits: 1,
});

/** قالب‌بندی عدد با جداکننده هزارگان. مثال: 1250000 => «۱٬۲۵۰٬۰۰۰» */
export function formatNumber(
  value: number,
  options: { digits?: DigitStyle; fractionDigits?: number } = {},
): string {
  const { digits = "fa", fractionDigits = 0 } = options;
  const formatter =
    fractionDigits > 0
      ? digits === "fa"
        ? faNumberDecimal
        : enNumberDecimal
      : digits === "fa"
        ? faNumber
        : enNumber;

  if (!Number.isFinite(value)) return "—";

  return fractionDigits > 0
    ? formatter.format(value)
    : formatter.format(Math.round(value));
}

/**
 * قالب‌بندی مبلغ به تومان.
 * مثال: formatToman(125000) => «۱۲۵٬۰۰۰ تومان»
 */
export function formatToman(
  value: number,
  options: { digits?: DigitStyle; showUnit?: boolean } = {},
): string {
  const { digits = "fa", showUnit = true } = options;
  const amount = formatNumber(value, { digits });
  return showUnit ? `${amount} تومان` : amount;
}

/** قالب‌بندی درصد. نمونه: formatPercent(0.234) => «۲۳٫۴٪» */
export function formatPercent(
  ratio: number,
  options: { digits?: DigitStyle } = {},
): string {
  const { digits = "fa" } = options;
  if (!Number.isFinite(ratio)) return "—";
  return (digits === "fa" ? faPercent : enPercent).format(ratio);
}

/** نمایش اعشار کوتاه برای مقادیر کوچک (مثل بهای تمام‌شده هر واحد). */
export function formatDecimal(
  value: number,
  options: { digits?: DigitStyle; maximumFractionDigits?: number } = {},
): string {
  const { digits = "fa", maximumFractionDigits = 2 } = options;
  if (!Number.isFinite(value)) return "—";
  const n = new Intl.NumberFormat(digits === "fa" ? "fa-IR" : "en-US", {
    maximumFractionDigits,
  });
  return n.format(value);
}

/** تبدیل سریع مبلغ خام به رشته فارسی بدون واحد (برای جدول‌ها). */
export function toPersianNumber(value: number | string): string {
  return toFaDigits(value);
}
