import { describe, expect, it } from "vitest";

/**
 * مدل مرجع رفتار توابع ویرایش سفارش (update_order_date / remove_order_item /
 * delete_order) — همان منطق SQL با همان ترتیب اعتبارسنجی‌ها.
 *
 * اصل «اتمیک»: هر تابع روی کپی کار می‌کند؛ اگر اعتبارسنجی خطا بدهد، exception
 * پرتاب می‌شود و کپی دور ریخته می‌شود — دقیقاً معادل rollback تراکنش در پایگاه
 * داده. بنابراین هر تست خطا باید state اصلی را دست‌نخورده ببیند.
 */

interface MItem {
  id: string;
  productId: string;
  qty: number;
  unitPrice: number;
}
interface MPayment {
  method: string;
  amount: number;
}
interface OrderState {
  status: "open" | "paid" | "cancelled";
  subtotal: number;
  discount: number;
  items: MItem[];
  payments: MPayment[];
  placedDate: string;
  timeOfDay: string;
  paidAt: string | null;
  stock: Record<string, number>;
  audit: Array<Record<string, unknown>>;
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const round3 = (n: number) => Math.round(n * 1000) / 1000;
const totalOf = (o: OrderState) => Math.max(o.subtotal - o.discount, 0);
const paidOf = (o: OrderState) => round2(o.payments.reduce((s, p) => s + p.amount, 0));
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

/** دستور پخت هر محصول (yield = 1) — مثل فرمول create_order/remove_order_item */
const RECIPES: Record<string, Array<{ ing: string; perUnit: number }>> = {
  latte: [
    { ing: "milk", perUnit: 0.2 },
    { ing: "espresso", perUnit: 18 },
  ],
  tea: [{ ing: "tea_leaf", perUnit: 2 }],
};

function baseOrder(payments: MPayment[], status: "paid" | "open" = "paid"): OrderState {
  return {
    status,
    subtotal: 130000, // 2 لاته (100000) + 1 چای (30000)
    discount: 0,
    items: [
      { id: "i1", productId: "latte", qty: 2, unitPrice: 50000 },
      { id: "i2", productId: "tea", qty: 1, unitPrice: 30000 },
    ],
    payments,
    placedDate: "2026-12-20",
    timeOfDay: "14:30:00",
    paidAt: status === "paid" ? "2026-12-20T14:30:00+03:30" : null,
    stock: { milk: 10, espresso: 100, tea_leaf: 50 },
    audit: [],
  };
}

const cashOrder = () => baseOrder([{ method: "cash", amount: 130000 }]);
const cardOrder = () => baseOrder([{ method: "card", amount: 130000 }]);
const splitOrder = () => baseOrder([
  { method: "cash", amount: 50000 },
  { method: "card", amount: 80000 },
]);
const openOrder = () => baseOrder([{ method: "cash", amount: 50000 }], "open");
const cancelledOrder = () => {
  const o = cashOrder();
  o.status = "cancelled";
  // لغو سفارش قبلاً موجودی را برگردانده (2 لاته + 1 چای)
  o.stock = { milk: 10.4, espresso: 136, tea_leaf: 52 };
  return o;
};

function requireAdmin(role: string) {
  if (role !== "admin") throw new Error("forbidden");
}

/** معادل remove_order_item — اعتبارسنجی‌ها با همان ترتیب SQL، روی کپی */
function removeOrderItem(state: OrderState, role: string, itemId: string, reason: string): OrderState {
  requireAdmin(role);
  if (!reason || reason.trim().length < 2) throw new Error("دلیل حذف قلم الزامی است");
  const next = clone(state);
  if (next.status === "cancelled") throw new Error("سفارش لغو‌شده قابل ویرایش نیست");
  const idx = next.items.findIndex((i) => i.id === itemId);
  if (idx < 0) throw new Error("قلم سفارش یافت نشد");
  if (next.items.length <= 1) throw new Error("سفارش باید حداقل یک قلم داشته باشد");
  const item = next.items[idx];

  // ۱) برگشت موجودی همان قلم (کالا به انبار برمی‌گردد — مثل _add_stock در SQL)
  for (const ri of RECIPES[item.productId] ?? []) {
    next.stock[ri.ing] = round3((next.stock[ri.ing] ?? 0) + item.qty * ri.perUnit);
  }

  // ۲) حذف قلم و بازمحاسبه جمع
  next.items.splice(idx, 1);
  next.subtotal = round2(next.items.reduce((s, i) => s + i.qty * i.unitPrice, 0));

  // ۳) اعتبارسنجی تخفیف
  if (next.discount > next.subtotal + 0.001) {
    throw new Error("تخفیف فعلی از جمع جدید سفارش بیشتر است");
  }

  const total = totalOf(next);
  let paid = paidOf(next);

  // ۴) کسر خودکار مازاد پرداختی از آخرین پرداخت‌ها
  const paidBefore = paid;
  let excess = paid - total;
  if (excess > 0.001) {
    for (let i = next.payments.length - 1; i >= 0 && excess > 0.001; i--) {
      const p = next.payments[i];
      if (p.amount <= excess + 0.001) {
        excess -= p.amount;
        next.payments.splice(i, 1);
      } else {
        p.amount = round2(p.amount - excess);
        excess = 0;
      }
    }
    paid = paidOf(next);
  }

  // ۵) وضعیت جدید
  const newStatus: "open" | "paid" = paid >= total - 0.001 ? "paid" : "open";
  next.status = newStatus;
  next.paidAt = newStatus === "paid" ? (next.paidAt ?? "now") : null;

  next.audit.push({
    action: "update",
    before: { subtotal: state.subtotal, status: state.status, paid: paidBefore },
    after: { reason, subtotal: next.subtotal, status: newStatus, paid },
  });
  return next;
}

/** معادل delete_order */
function deleteOrder(state: OrderState, role: string, reason: string): OrderState {
  requireAdmin(role);
  if (!reason || reason.trim().length < 2) throw new Error("دلیل حذف سفارش الزامی است");
  const next = clone(state);
  const snapshot = {
    status: next.status,
    total: totalOf(next),
    items: next.items.length,
    payments: next.payments.map((p) => ({ ...p })),
  };

  // فقط برای سفارش غیرلغوشده موجودی برمی‌گردد (لغو قبلاً برگردانده)
  if (next.status !== "cancelled") {
    for (const item of next.items) {
      for (const ri of RECIPES[item.productId] ?? []) {
        next.stock[ri.ing] = round3((next.stock[ri.ing] ?? 0) + item.qty * ri.perUnit);
      }
    }
  }

  next.audit.push({ action: "delete", before: snapshot, after: { reason } });
  // cascade: اقلام و پرداخت‌ها همراه سفارش حذف می‌شوند
  next.items = [];
  next.payments = [];
  next.status = "cancelled";
  return next;
}

/** معادل update_order_date (تاریخ آینده ممنوع؛ ساعت اصلی حفظ می‌شود) */
function updateOrderDate(state: OrderState, role: string, dateKey: string, todayKey: string): OrderState {
  requireAdmin(role);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) throw new Error("تاریخ سفارش نامعتبر است");
  if (dateKey > todayKey) throw new Error("تاریخ سفارش نمی‌تواند برای آینده باشد");
  const next = clone(state);
  if (next.status === "cancelled") throw new Error("سفارش لغو‌شده قابل ویرایش نیست");
  next.placedDate = dateKey; // timeOfDay دست‌نخورده می‌ماند
  next.audit.push({ action: "update", before: { placedDate: state.placedDate }, after: { placedDate: dateKey } });
  return next;
}

const TODAY = "2026-12-29";

describe("سناریوی سفارش نقدی", () => {
  it("حذف قلم از سفارش کامل پرداخت‌شده: موجودی برمی‌گردد و مازاد نقدی کسر می‌شود", () => {
    const order = cashOrder();
    const next = removeOrderItem(order, "admin", "i2", "اشتباه در ثبت");
    expect(next.items).toHaveLength(1);
    expect(next.subtotal).toBe(100000);
    // برگشت موجودی فقط برای چای
    expect(next.stock.tea_leaf).toBe(52);
    expect(next.stock.milk).toBe(10);
    expect(next.stock.espresso).toBe(100);
    // پرداخت 130000 → 100000 کسر شد و سفارش همچنان پرداخت‌شده است
    expect(next.payments).toEqual([{ method: "cash", amount: 100000 }]);
    expect(paidOf(next)).toBe(100000);
    expect(next.status).toBe("paid");
    expect(next.paidAt).toBe(order.paidAt);
    expect(next.audit[0].after).toMatchObject({ paid: 100000 });
  });

  it("حذف قلم با دلیل خالی یا توسط کارمند ممنوع است و state دست نمی‌خورد", () => {
    const order = cashOrder();
    const snap = JSON.stringify(order);
    expect(() => removeOrderItem(order, "admin", "i2", "")).toThrow("دلیل حذف قلم الزامی است");
    expect(() => removeOrderItem(order, "staff", "i2", "دلیل")).toThrow("forbidden");
    expect(JSON.stringify(order)).toBe(snap);
  });
});

describe("سناریوی سفارش کارتی و ترکیبی", () => {
  it("کارتی: کسر پرداخت از ردیف کارت و حفظ وضعیت پرداخت‌شده", () => {
    const next = removeOrderItem(cardOrder(), "admin", "i1", "کم کردن لاته");
    expect(next.subtotal).toBe(30000);
    expect(next.payments).toEqual([{ method: "card", amount: 30000 }]);
    expect(next.status).toBe("paid");
    // موجودی لاته برگشته
    expect(next.stock.milk).toBeCloseTo(10.4, 6);
    expect(next.stock.espresso).toBe(136);
  });

  it("ترکیبی: مازاد از آخرین ردیف پرداخت (کارت) کسر می‌شود، ردیف نقدی دست‌نخورده می‌ماند", () => {
    const next = removeOrderItem(splitOrder(), "admin", "i2", "اشتباه");
    expect(next.subtotal).toBe(100000);
    expect(next.payments).toEqual([
      { method: "cash", amount: 50000 },
      { method: "card", amount: 50000 },
    ]);
    expect(paidOf(next)).toBe(100000);
    expect(next.status).toBe("paid");
  });

  it("سفارش نیمه‌باز: بعد از حذف قلم، پرداخت تکمیل‌شده و وضعیت paid می‌شود", () => {
    const order = openOrder(); // پرداخت 50000 از 130000
    const next = removeOrderItem(order, "admin", "i2", "کم کردن چای");
    // مبلغ جدید 100000 > پرداخت 50000 → بدون کسر، سفارش باز می‌ماند
    expect(next.status).toBe("open");
    expect(paidOf(next)).toBe(50000);

    // حالت برعکس: پرداخت 120000 (بیشتر از مبلغ جدید 100000)
    const over = openOrder();
    over.payments = [{ method: "cash", amount: 120000 }];
    const fixed = removeOrderItem(over, "admin", "i2", "کم کردن چای");
    expect(fixed.payments).toEqual([{ method: "cash", amount: 100000 }]);
    expect(fixed.status).toBe("paid");
  });
});

describe("سناریوهای محافظتی حذف قلم", () => {
  it("حذف آخرین قلم ممنوع است", () => {
    const order = cashOrder();
    const first = removeOrderItem(order, "admin", "i2", "دلیل معتبر");
    const snap = JSON.stringify(first);
    expect(() => removeOrderItem(first, "admin", "i1", "دلیل معتبر")).toThrow("حداقل یک قلم");
    expect(JSON.stringify(first)).toBe(snap);
  });

  it("اگر تخفیف از جمع جدید بیشتر شود، حذف متوقف و state دست‌نخورده می‌ماند", () => {
    const order = cashOrder();
    order.discount = 130000; // تخفیف کل → مبلغ نهایی صفر
    const snap = JSON.stringify(order);
    expect(() => removeOrderItem(order, "admin", "i2", "دلیل")).toThrow("تخفیف فعلی از جمع جدید سفارش بیشتر است");
    expect(JSON.stringify(order)).toBe(snap);
  });

  it("حذف قلم از سفارش لغو‌شده ممنوع است", () => {
    const order = cancelledOrder();
    const snap = JSON.stringify(order);
    expect(() => removeOrderItem(order, "admin", "i2", "دلیل")).toThrow("لغو‌شده قابل ویرایش نیست");
    expect(JSON.stringify(order)).toBe(snap);
  });

  it("خطای حذف قلم هیچ تغییر ناقصی در موجودی/پرداخت/سفارش باقی نمی‌گذارد (اتمیک)", () => {
    const order = cashOrder();
    order.discount = 130000;
    const snap = JSON.stringify(order);
    expect(() => removeOrderItem(order, "admin", "i2", "دلیل")).toThrow();
    expect(JSON.stringify(order)).toBe(snap);
    expect(order.items).toHaveLength(2);
    expect(order.stock.tea_leaf).toBe(50);
    expect(order.payments[0].amount).toBe(130000);
  });
});

describe("سناریوی حذف کامل سفارش", () => {
  it("سفارش نقدی: موجودی کامل برمی‌گردد، پرداخت‌ها حذف و اسنپ‌شات در Audit می‌ماند", () => {
    const order = cashOrder();
    const next = deleteOrder(order, "admin", "پاک‌سازی تست");
    expect(next.items).toHaveLength(0);
    expect(next.payments).toHaveLength(0);
    expect(next.stock).toEqual({ milk: 10.4, espresso: 136, tea_leaf: 52 });
    const entry = next.audit[0] as { action: string; before: { items: number; payments: Array<{ amount: number }>; status: string } };
    expect(entry.action).toBe("delete");
    expect(entry.before.items).toBe(2);
    expect(entry.before.payments).toEqual([{ method: "cash", amount: 130000 }]);
    expect(entry.before.status).toBe("paid");
  });

  it("سفارش ترکیبی: هر دو پرداخت در اسنپ‌شات Audit هستند", () => {
    const next = deleteOrder(splitOrder(), "admin", "دلیل معتبر");
    const entry = next.audit[0] as { before: { payments: MPayment[] } };
    expect(entry.before.payments).toHaveLength(2);
    expect(entry.before.payments.reduce((s, p) => s + p.amount, 0)).toBe(130000);
  });

  it("سفارش لغو‌شده: موجودی دوباره برنمی‌گردد (لغو قبلاً برگردانده)", () => {
    const order = cancelledOrder();
    const next = deleteOrder(order, "admin", "دلیل معتبر");
    expect(next.stock).toEqual({ milk: 10.4, espresso: 136, tea_leaf: 52 });
    const entry = next.audit[0] as { before: { status: string } };
    expect(entry.before.status).toBe("cancelled");
  });

  it("حذف سفارش بدون دلیل یا توسط کارمند ممنوع است", () => {
    const order = cashOrder();
    const snap = JSON.stringify(order);
    expect(() => deleteOrder(order, "admin", "")).toThrow("دلیل حذف سفارش الزامی است");
    expect(() => deleteOrder(order, "staff", "دلیل")).toThrow("forbidden");
    expect(JSON.stringify(order)).toBe(snap);
  });
});

describe("سناریوی ویرایش تاریخ سفارش", () => {
  it("تاریخ گذشته اعمال و ساعت اصلی سفارش حفظ می‌شود", () => {
    const order = cashOrder();
    const next = updateOrderDate(order, "admin", "2026-12-25", TODAY);
    expect(next.placedDate).toBe("2026-12-25");
    expect(next.timeOfDay).toBe("14:30:00"); // گزارش ساعتی بهم نمی‌ریزد
    expect(next.audit[0].after).toMatchObject({ placedDate: "2026-12-25" });
  });

  it("تاریخ امروز مجاز و تاریخ آینده ممنوع است", () => {
    const order = cashOrder();
    expect(updateOrderDate(order, "admin", "2026-12-29", TODAY).placedDate).toBe("2026-12-29");
    const snap = JSON.stringify(order);
    expect(() => updateOrderDate(order, "admin", "2026-12-30", TODAY)).toThrow("برای آینده باشد");
    expect(JSON.stringify(order)).toBe(snap);
  });

  it("ویرایش تاریخ سفارش لغو‌شده ممنوع است و تاریخ نامعتبر رد می‌شود", () => {
    const cancelled = cancelledOrder();
    const snap = JSON.stringify(cancelled);
    expect(() => updateOrderDate(cancelled, "admin", "2026-12-25", TODAY)).toThrow("لغو‌شده قابل ویرایش نیست");
    expect(() => updateOrderDate(cashOrder(), "admin", "1405/10/01", TODAY)).toThrow("نامعتبر است");
    expect(JSON.stringify(cancelled)).toBe(snap);
  });
});
