/**
 * تبدیل ارقام بین فارسی و لاتین.
 *
 * نکته: این ماژول عمداً از `Intl` استفاده نمی‌کند تا خروجی کاملاً قطعی و
 * مستقل از نسخه ICU باشد. برای جداکننده هزارگان و درصد از `numbers.ts` استفاده کنید.
 */

const FA_DIGITS = ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"] as const;
const EN_DIGITS = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"] as const;

/** تبدیل ارقام لاتین یک رشته/عدد به ارقام فارسی (۰ تا ۹). */
export function toFaDigits(value: string | number): string {
  return String(value).replace(/[0-9]/g, (d) => FA_DIGITS[Number(d)]);
}

/** تبدیل ارقام فارسی و عربی به ارقام لاتین. */
export function toEnDigits(value: string): string {
  return value.replace(/[۰-۹]/g, (d) => String(FA_DIGITS.indexOf(d as never)))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
}

/** افزودن صفر سمت چپ تا رسیدن به عرض دلخواه. مثال: pad2(5) => "05" */
export function pad2(value: number): string {
  return value < 10 ? `0${value}` : String(value);
}

export { EN_DIGITS };
