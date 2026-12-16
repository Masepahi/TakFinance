/** محاسبه تخفیف سفارش (مبلغی یا درصدی) — خالص، مشترک بین UI و سرور */

export type DiscountMode = "amount" | "percent";

export interface DiscountResult {
  discount: number;
  total: number;
  error?: string;
}

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function computeOrderDiscount(input: {
  subtotal: number;
  mode: DiscountMode;
  value: number;
}): DiscountResult {
  const subtotal = Math.max(round2(Number(input.subtotal) || 0), 0);
  const value = Number(input.value);
  if (!Number.isFinite(value) || value < 0) {
    return { discount: 0, total: subtotal, error: "مقدار تخفیف نامعتبر است." };
  }
  if (input.mode === "percent") {
    if (value > 100) {
      return { discount: 0, total: subtotal, error: "درصد تخفیف باید بین ۰ تا ۱۰۰ باشد." };
    }
    const discount = Math.min(round2((subtotal * value) / 100), subtotal);
    return { discount, total: round2(subtotal - discount) };
  }
  // تخفیف مبلغی: مقدار بیشتر از جمع سفارش به سقف جمع محدود می‌شود تا مبلغ نهایی منفی نشود
  const discount = Math.min(round2(value), subtotal);
  return { discount, total: round2(subtotal - discount) };
}

/** توضیح متنی تخفیف برای ذخیره در سفارش و نمایش در گزارش‌ها */
export function describeDiscount(mode: DiscountMode, value: number, reason?: string): string | null {
  const cleanReason = (reason ?? "").trim();
  const label = mode === "percent" && Number(value) > 0 ? `تخفیف ${value} درصد` : "";
  const text = [label, cleanReason].filter(Boolean).join(" — ");
  return text || null;
}
