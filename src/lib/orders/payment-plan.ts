/**
 * منطق خالص ساخت ردیف‌های پرداخت صندوق فروش (نقدی، کارت‌خوان، ترکیبی).
 * خروجی مستقیماً به add_order_payment / create_order داده می‌شود.
 */

export type PaymentMode = "cash" | "card" | "transfer" | "split";

export interface PaymentMethodOption {
  id: string;
  code: string;
  name?: string;
}

export interface ResolvedPayment {
  method_id: string;
  amount: number;
}

export interface PaymentPlanResult {
  payments: ResolvedPayment[];
  error?: string;
}

export function resolvePayments(input: {
  mode: PaymentMode;
  total: number;
  methods: PaymentMethodOption[];
  splitAmounts?: Record<string, string>;
}): PaymentPlanResult {
  const total = Math.max(Math.round((Number(input.total) || 0) * 100) / 100, 0);
  if (total === 0) {
    return { payments: [] };
  }

  if (input.mode === "cash" || input.mode === "card" || input.mode === "transfer") {
    const wanted =
      input.mode === "cash" ? "cash" : input.mode === "card" ? "card" : "bank_transfer";
    const method =
      input.methods.find((m) => m.code === wanted) ??
      (input.mode === "card" ? input.methods.find((m) => m.code !== "cash") : undefined);
    if (!method) {
      return {
        payments: [],
        error:
          input.mode === "transfer"
            ? "روش پرداخت «کارت به کارت» هنوز تعریف نشده است؛ از مدیر بخواهید آن را در تنظیمات فعال کند."
            : "روش پرداخت انتخاب‌شده در دسترس نیست.",
      };
    }
    return { payments: [{ method_id: method.id, amount: total }] };
  }

  const amounts = input.splitAmounts ?? {};
  const payments = input.methods
    .map((m) => ({ method_id: m.id, amount: Math.round((Number(amounts[m.id]) || 0) * 100) / 100 }))
    .filter((p) => p.amount > 0);
  const paid = payments.reduce((s, p) => s + p.amount, 0);
  if (Math.abs(paid - total) > 0.001) {
    return { payments: [], error: "جمع مبالغ پرداخت ترکیبی باید دقیقاً برابر مبلغ نهایی باشد." };
  }
  return { payments };
}
