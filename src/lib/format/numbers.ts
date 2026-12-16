/**
 * قالب‌بندی اعداد و مبالغ فارسی — تومان، درصد، اعشار.
 */

import { toFaDigits } from "./digits";

export type DigitStyle = "fa" | "en";

const faNumber = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 0 });
const enNumber = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const faPercent = new Intl.NumberFormat("fa-IR", {
  style: "percent",
  maximumFractionDigits: 1,
});
const enPercent = new Intl.NumberFormat("en-US", {
  style: "percent",
  maximumFractionDigits: 1,
});

function decimalFormatter(digits: DigitStyle, fractionDigits: number): Intl.NumberFormat {
  return new Intl.NumberFormat(digits === "fa" ? "fa-IR" : "en-US", {
    maximumFractionDigits: fractionDigits,
    minimumFractionDigits: 0,
  });
}

/** قالب‌بندی عدد با جداکننده هزارگان و ارقام فارسی. مثال: 1250000 => ۱٬۲۵۰٬۰۰۰ */
export function formatNumber(
  value: number,
  options: { digits?: DigitStyle; fractionDigits?: number } = {},
): string {
  const { digits = "fa", fractionDigits = 0 } = options;
  if (!Number.isFinite(value)) return "—";
  if (fractionDigits > 0) {
    return decimalFormatter(digits, fractionDigits).format(value);
  }
  return (digits === "fa" ? faNumber : enNumber).format(Math.round(value));
}

/** قالب‌بندی مبلغ به تومان. مثال: formatToman(125000) => ۱۲۵٬۰۰۰ تومان */
export function formatToman(
  value: number,
  options: { digits?: DigitStyle; showUnit?: boolean } = {},
): string {
  const { digits = "fa", showUnit = true } = options;
  const amount = formatNumber(value, { digits });
  return showUnit ? `${amount} تومان` : amount;
}

/** قالب‌بندی درصد. مثال: formatPercent(0.234) => ۲۳٫۴٪ */
export function formatPercent(
  ratio: number,
  options: { digits?: DigitStyle } = {},
): string {
  const { digits = "fa" } = options;
  if (!Number.isFinite(ratio)) return "—";
  return (digits === "fa" ? faPercent : enPercent).format(ratio);
}

/** عدد اعشاری با تعداد رقم اعشار مشخص */
export function formatDecimal(
  value: number,
  options: { digits?: DigitStyle; fractionDigits?: number } = {},
): string {
  const { digits = "fa", fractionDigits = 2 } = options;
  if (!Number.isFinite(value)) return "—";
  return new Intl.NumberFormat(digits === "fa" ? "fa-IR" : "en-US", {
    maximumFractionDigits: fractionDigits,
    minimumFractionDigits: 0,
  }).format(value);
}

export function toPersianNumber(value: number | string): string {
  return toFaDigits(value);
}
