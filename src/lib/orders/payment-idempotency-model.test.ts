import { describe, expect, it } from "vitest";

/**
 * مدل مرجع رفتار تابع add_order_payment برای آزمون سناریوهای درخواست تکراری و
 * خطای میانی. رفتار دقیقاً مطابق Migration جدید است:
 *  - درخواست با کلید یکتا در جدول order_payment_requests ثبت می‌شود.
 *  - همه ردیف‌های پرداخت یک درخواست همان کلید را دارند (ایندکس غیریکتا).
 *  - خطا در هر ردیف کل تراکنش (درخواست + ردیف‌های قبلی) را برمی‌گرداند.
 */
interface PaymentRow { order_id: string; method_id: string; amount: number; client_token: string | null; }
interface ModelState { requests: Map<string, string>; payments: PaymentRow[]; orderPaid: boolean; }

function addOrderPayment(
  state: ModelState,
  orderId: string,
  total: number,
  rows: Array<{ method_id: string; amount: number }>,
  token: string | null,
): { state: ModelState; inserted: number } {
  // کپی تراکنشی: تا پایان موفق، هیچ تغییری روی state اصلی اعمال نمی‌شود
  const next: ModelState = {
    requests: new Map(state.requests),
    payments: [...state.payments],
    orderPaid: state.orderPaid,
  };
  if (token && next.requests.has(token)) {
    if (next.requests.get(token) !== orderId) throw new Error("token-order-mismatch");
    return { state, inserted: 0 };
  }
  if (!rows.length) throw new Error("no-payments");
  let paid = next.payments.filter((p) => p.order_id === orderId).reduce((s, p) => s + p.amount, 0);
  if (token) next.requests.set(token, orderId);
  let inserted = 0;
  for (const row of rows) {
    if (!(row.amount > 0)) throw new Error("invalid-amount"); // rollback: state اصلی دست‌نخورده می‌ماند
    next.payments.push({ order_id: orderId, method_id: row.method_id, amount: row.amount, client_token: token });
    inserted++;
    paid += row.amount;
    if (paid > total + 0.001) throw new Error("overpaid");
  }
  if (paid >= total - 0.001) next.orderPaid = true;
  return { state: next, inserted };
}

const empty = (): ModelState => ({ requests: new Map(), payments: [], orderPaid: false });

describe("add_order_payment — پرداخت نقدی و کارتی", () => {
  it("پرداخت نقدی یک ردیف ثبت می‌کند و سفارش را تسویه می‌کند", () => {
    const r = addOrderPayment(empty(), "o1", 100000, [{ method_id: "cash", amount: 100000 }], "tok-cash");
    expect(r.inserted).toBe(1);
    expect(r.state.payments).toHaveLength(1);
    expect(r.state.orderPaid).toBe(true);
  });

  it("پرداخت کارتی یک ردیف ثبت می‌کند", () => {
    const r = addOrderPayment(empty(), "o1", 150000, [{ method_id: "card", amount: 150000 }], "tok-card");
    expect(r.state.payments[0].method_id).toBe("card");
    expect(r.state.orderPaid).toBe(true);
  });
});

describe("add_order_payment — پرداخت ترکیبی چندردیفی و تکراری", () => {
  it("پرداخت ترکیبی هر دو ردیف را با یک توکن ثبت می‌کند (بدون تداخل UNIQUE)", () => {
    const r = addOrderPayment(
      empty(), "o1", 300000,
      [{ method_id: "cash", amount: 100000 }, { method_id: "card", amount: 200000 }],
      "tok-split",
    );
    expect(r.inserted).toBe(2);
    expect(r.state.payments).toHaveLength(2);
    expect(new Set(r.state.payments.map((p) => p.client_token))).toEqual(new Set(["tok-split"]));
    expect(r.state.orderPaid).toBe(true);
  });

  it("اجرای مجدد همان درخواست هیچ ردیف جدیدی نمی‌سازد", () => {
    const first = addOrderPayment(
      empty(), "o1", 300000,
      [{ method_id: "cash", amount: 100000 }, { method_id: "card", amount: 200000 }],
      "tok-split",
    );
    const second = addOrderPayment(
      first.state, "o1", 300000,
      [{ method_id: "cash", amount: 100000 }, { method_id: "card", amount: 200000 }],
      "tok-split",
    );
    expect(second.inserted).toBe(0);
    expect(second.state.payments).toHaveLength(2);
  });

  it("پرداخت ترکیبی ناقص، سفارش را باز نگه می‌دارد", () => {
    const first = addOrderPayment(empty(), "o1", 300000, [{ method_id: "cash", amount: 100000 }], "tok-1");
    expect(first.state.orderPaid).toBe(false);
    const second = addOrderPayment(first.state, "o1", 300000, [{ method_id: "card", amount: 200000 }], "tok-2");
    expect(second.state.payments).toHaveLength(2);
    expect(second.state.orderPaid).toBe(true);
  });
});

describe("add_order_payment — خطای میانی و اتمیک بودن", () => {
  it("مبلغ نامعتبر در ردیف دوم کل درخواست را برمی‌گرداند (هیچ ردیفی ثبت نمی‌شود)", () => {
    const base = empty();
    expect(() =>
      addOrderPayment(
        base, "o1", 300000,
        [{ method_id: "cash", amount: 100000 }, { method_id: "card", amount: 0 }],
        "tok-bad",
      ),
    ).toThrow("invalid-amount");
    // state اصلی دست‌نخورده است: نه ردیفی ثبت شده، نه توکنیclaim شده، نه وضعیت پرداخت تغییر کرده
    expect(base.payments).toHaveLength(0);
    expect(base.requests.size).toBe(0);
    expect(base.orderPaid).toBe(false);
  });

  it("جمع بیش از مبلغ سفارش کل عملیات را برمی‌گرداند", () => {
    const base = empty();
    expect(() =>
      addOrderPayment(
        base, "o1", 100000,
        [{ method_id: "cash", amount: 60000 }, { method_id: "card", amount: 50000 }],
        "tok-over",
      ),
    ).toThrow("overpaid");
    expect(base.payments).toHaveLength(0);
    expect(base.requests.size).toBe(0);
  });

  it("همان توکن برای سفارش دیگر خطا می‌دهد", () => {
    const first = addOrderPayment(empty(), "o1", 100000, [{ method_id: "cash", amount: 100000 }], "tok-x");
    expect(() =>
      addOrderPayment(first.state, "o2", 100000, [{ method_id: "cash", amount: 100000 }], "tok-x"),
    ).toThrow("token-order-mismatch");
  });
});
