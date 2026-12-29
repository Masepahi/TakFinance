import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { computeOrderDiscount, describeDiscount } from "./discount";
import { splitBill } from "./split-bill";
import { rankTopSellers } from "./top-sellers";
import { resolvePayments } from "./payment-plan";
import { weightedAverageCost } from "@/lib/finance/calc";
import { allowedPurchaseUnits, convertPurchaseLine, preparePurchaseLine } from "@/lib/purchases/convert";
import {
  addIngredientToCart,
  changeCartLineQuantity,
  linePriceFromTotal,
  lineTotalFromPrice,
  removeCartLine,
  type PurchaseCartLine,
} from "@/lib/purchases/cart";

const read = (rel: string) => readFileSync(path.join(process.cwd(), rel), "utf8");
const lower = (rel: string) => read(rel).toLowerCase();

describe("تخفیف مبلغی و درصدی", () => {
  it("درصد صفر، معمولی و ۱۰۰ درست محاسبه می‌شوند", () => {
    expect(computeOrderDiscount({ subtotal: 250000, mode: "percent", value: 0 })).toEqual({ discount: 0, total: 250000 });
    expect(computeOrderDiscount({ subtotal: 250000, mode: "percent", value: 10 })).toEqual({ discount: 25000, total: 225000 });
    expect(computeOrderDiscount({ subtotal: 250000, mode: "percent", value: 100 })).toEqual({ discount: 250000, total: 0 });
  });

  it("گرد کردن درصدی تا دو رقم اعشار یکسان است (مثلاً ۱۵٪ از ۳۳۳٬۳۳۳)", () => {
    const r = computeOrderDiscount({ subtotal: 333333, mode: "percent", value: 15 });
    expect(r.discount).toBe(49999.95);
    expect(r.total).toBe(283333.05);
  });

  it("درصد نامعتبر (منفی یا بیشتر از ۱۰۰ یا NaN یا بی‌نهایت) رد می‌شود", () => {
    for (const value of [-1, 101, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(computeOrderDiscount({ subtotal: 100000, mode: "percent", value }).error).toBeTruthy();
    }
  });

  it("تخفیف مبلغی منفی رد و مبلغ بیشتر از جمع محدود می‌شود تا نهایی منفی نشود", () => {
    expect(computeOrderDiscount({ subtotal: 100000, mode: "amount", value: -5 }).error).toBeTruthy();
    expect(computeOrderDiscount({ subtotal: 100000, mode: "amount", value: 50000 })).toEqual({ discount: 50000, total: 50000 });
    expect(computeOrderDiscount({ subtotal: 100000, mode: "amount", value: 200000 })).toEqual({ discount: 100000, total: 0 });
    expect(computeOrderDiscount({ subtotal: 100000, mode: "amount", value: Number.NaN }).error).toBeTruthy();
  });

  it("توضیح تخفیف درصدی برای ذخیره در سفارش ساخته می‌شود و ۰٪ توضیح بی‌مورد نمی‌سازد", () => {
    expect(describeDiscount("percent", 15, "")).toBe("تخفیف 15 درصد");
    expect(describeDiscount("amount", 1000, "مشتری ثابت")).toBe("مشتری ثابت");
    expect(describeDiscount("percent", 0, "")).toBeNull();
    expect(describeDiscount("amount", 0, "")).toBeNull();
  });
});

describe("تقسیم دنگی صورت‌حساب", () => {
  it("تقسیم دقیق بین ۲، ۳ و ۴ نفر", () => {
    expect(splitBill(200000, 2).shares).toEqual([100000, 100000]);
    expect(splitBill(300000, 3).shares).toEqual([100000, 100000, 100000]);
    expect(splitBill(400000, 4).shares).toEqual([100000, 100000, 100000, 100000]);
  });

  it("تقسیم غیردقیق: باقی‌مانده به نفرات اول اضافه می‌شود و جمع دقیقاً برابر کل است", () => {
    const cases: Array<[number, number]> = [
      [100000, 3],
      [100001, 3],
      [123457, 4],
      [500000, 7],
      [99999, 13],
      [100.5, 4],
      [283333.05, 3],
    ];
    for (const [total, people] of cases) {
      const r = splitBill(total, people);
      expect(r.shares).toHaveLength(people);
      const sumCents = r.shares.reduce((s, x) => s + Math.round(x * 100), 0);
      expect(sumCents).toBe(Math.round(total * 100));
      const cents = r.shares.map((x) => Math.round(x * 100));
      const maxCents = Math.max(...cents);
      const minCents = Math.min(...cents);
      expect(maxCents - minCents).toBeLessThanOrEqual(1);
      expect(cents[0]).toBeGreaterThanOrEqual(cents[people - 1]);
    }
  });

  it("تعداد نفرات یا مبلغ نامعتبر رد می‌شود", () => {
    expect(splitBill(100000, 0).error).toBeTruthy();
    expect(splitBill(100000, -2).error).toBeTruthy();
    expect(splitBill(100000, 2.5).error).toBeTruthy();
    expect(splitBill(100000, Number.NaN).error).toBeTruthy();
    expect(splitBill(100000, 101).error).toBeTruthy();
    expect(splitBill(-100, 2).error).toBeTruthy();
  });
});

describe("تبدیل واحد خرید", () => {
  it("گرم/کیلوگرم و میلی‌لیتر/لیتر", () => {
    const kg = convertPurchaseLine({ quantity: 2, unitPrice: 1200000, unit: "kg", baseUnit: "g" });
    expect(kg.quantity).toBe(2000);
    expect(kg.unit_price).toBe(1200);
    const g = convertPurchaseLine({ quantity: 350, unitPrice: 1200, unit: "g", baseUnit: "g" });
    expect(g).toEqual({ quantity: 350, unit_price: 1200 });
    // ۱٫۵ لیتر به قیمت ۹۰٬۰۰۰ تومان هر لیتر => ۱۵۰۰ میلی‌لیتر به قیمت ۹۰ تومان هر میلی‌لیتر
    const L = convertPurchaseLine({ quantity: 1.5, unitPrice: 90000, unit: "L", baseUnit: "ml" });
    expect(L.quantity).toBe(1500);
    expect(L.unit_price).toBe(90);
  });

  it("بسته‌بندی: مقدار پایه و قیمت پایه از اندازه بسته محاسبه می‌شود", () => {
    const pack = convertPurchaseLine({ quantity: 2, unitPrice: 500000, unit: "pack", baseUnit: "g", packBaseQuantity: 500 });
    expect(pack.quantity).toBe(1000);
    expect(pack.unit_price).toBe(1000);
  });

  it("واحد ناسازگار یا بسته بدون اندازه رد می‌شود", () => {
    expect(convertPurchaseLine({ quantity: 1, unitPrice: 100, unit: "kg", baseUnit: "ml" }).error).toBeTruthy();
    expect(convertPurchaseLine({ quantity: 1, unitPrice: 100, unit: "pack", baseUnit: "g", packBaseQuantity: null }).error).toBeTruthy();
    expect(convertPurchaseLine({ quantity: 0, unitPrice: 100, unit: "g", baseUnit: "g" }).error).toBeTruthy();
    expect(allowedPurchaseUnits("ml")).toEqual(["ml", "L", "pack"]);
  });

  it("گرد کردن نمایش و ارسال با پایگاه داده یکسان است (۳ رقم مقدار، ۴ رقم قیمت، ۲ رقم جمع)", () => {
    const ready = preparePurchaseLine({ quantity: 1, unitPrice: 300000, unit: "pack", baseUnit: "g", packBaseQuantity: 300 });
    expect(ready.error).toBeUndefined();
    expect(ready.quantity).toBe(300);
    expect(ready.unit_price).toBe(1000);
    expect(ready.line_total).toBe(300000);
    const repeating = preparePurchaseLine({ quantity: 1, unitPrice: 500000, unit: "pack", baseUnit: "g", packBaseQuantity: 300 });
    expect(repeating.quantity).toBe(300);
    expect(repeating.unit_price).toBe(1666.6667);
    expect(repeating.line_total).toBe(500000.01);
  });
});

describe("سبد خرید کلیکی خرید", () => {
  const a = { id: "a", unit: "g" as const, averageCost: 1200 };
  const b = { id: "b", unit: "ml" as const, averageCost: 0 };

  it("ثبت چند قلم و افزایش تعداد با کلیک مجدد روی همان قلم", () => {
    let lines: PurchaseCartLine[] = [];
    lines = addIngredientToCart(lines, a, "k1");
    expect(lines).toHaveLength(1);
    expect(lines[0].quantity).toBe("1");
    expect(lines[0].unit_price).toBe("1200");
    lines = addIngredientToCart(lines, b, "k2");
    expect(lines).toHaveLength(2);
    expect(lines[1].unit_price).toBe("");
    // کلیک مجدد روی قلم اول: همان ردیف یک واحد افزایش می‌یابد
    lines = addIngredientToCart(lines, a, "k3");
    expect(lines).toHaveLength(2);
    expect(lines[0].quantity).toBe("2");
    expect(lines[0].key).toBe("k1");
  });

  it("کاهش/افزایش تعداد و حذف قلم", () => {
    let lines = addIngredientToCart([], a, "k1");
    lines = changeCartLineQuantity(lines, "k1", 1);
    expect(lines[0].quantity).toBe("2");
    lines = changeCartLineQuantity(lines, "k1", -1);
    expect(lines[0].quantity).toBe("1");
    lines = removeCartLine(lines, "k1");
    expect(lines).toHaveLength(0);
  });

  it("کلیک مجدد پس از تغییر واحد به کیلوگرم، ردیف جدید نمی‌سازد اما مقدار را گم نمی‌کند", () => {
    let lines = addIngredientToCart([], a, "k1");
    lines = lines.map((l) => ({ ...l, unit: "kg" as const, quantity: "1.5" }));
    lines = addIngredientToCart(lines, a, "k2");
    // ردیف کیلوگرمی دست‌نخورده می‌ماند و یک ردیف گرمی جدید اضافه می‌شود
    expect(lines).toHaveLength(2);
    expect(lines[0].quantity).toBe("1.5");
    expect(lines[0].unit).toBe("kg");
  });
});

describe("مبلغ کل قلم و حساب خودکار قیمت واحد", () => {
  it("قیمت واحد × مقدار = مبلغ کل (گرد ۲ رقم اعشار)", () => {
    expect(lineTotalFromPrice(600, 3000)).toBe(1800000);
    expect(lineTotalFromPrice(16.23, 1600)).toBe(25968);
    // گرد کردن مثل فاکتور (۲ رقم)
    expect(lineTotalFromPrice(333.3333, 3)).toBe(1000);
    expect(lineTotalFromPrice(0.1, 3)).toBe(0.3);
  });

  it("مبلغ کل ÷ مقدار = قیمت واحد (گرد ۴ رقم اعشار مثل پایگاه داده)", () => {
    expect(linePriceFromTotal(1800000, 3000)).toBe(600);
    expect(linePriceFromTotal(1000, 3)).toBe(333.3333);
    expect(linePriceFromTotal(25968, 1600)).toBe(16.23);
  });

  it("ورودی نامعتبر (صفر/منفی/غیرعددی) null برمی‌گرداند", () => {
    expect(lineTotalFromPrice(Number.NaN, 10)).toBeNull();
    expect(lineTotalFromPrice(-5, 10)).toBeNull();
    expect(lineTotalFromPrice(100, 0)).toBeNull();
    expect(linePriceFromTotal(Number.NaN, 10)).toBeNull();
    expect(linePriceFromTotal(100, -1)).toBeNull();
    expect(linePriceFromTotal(100, Number.NaN)).toBeNull();
  });

  it("گردش کامل: مبلغ کل → قیمت واحد → دوباره مبلغ کل همان عدد است", () => {
    const total = 1800000;
    const price = linePriceFromTotal(total, 3000)!;
    expect(lineTotalFromPrice(price, 3000)).toBe(total);
    const total2 = 25968;
    const price2 = linePriceFromTotal(total2, 1600)!;
    expect(lineTotalFromPrice(price2, 1600)).toBe(total2);
  });
});

describe("میانگین موزون بهای خرید", () => {
  it("تغییر قیمت خرید، میانگین را بر اساس موجودی قبلی و مقدار جدید محاسبه می‌کند", () => {
    expect(weightedAverageCost(10, 100, 30, 120)).toBeCloseTo(115, 6);
    expect(weightedAverageCost(0, 0, 5, 200)).toBeCloseTo(200, 6);
    expect(weightedAverageCost(60, 66.91, 40, 80.2)).toBeCloseTo(
      (60 * 66.91 + 40 * 80.2) / 100,
      6,
    );
  });
});

describe("پرداخت نقدی، کارتی و ترکیبی با مبالغ اعشاری تخفیف درصدی", () => {
  const methods = [
    { id: "m-cash", code: "cash" },
    { id: "m-card", code: "card" },
  ];
  it("مبلغ نهایی اعشاری در نقدی/کارتی/ترکیبی دقیق کنترل می‌شود", () => {
    const total = computeOrderDiscount({ subtotal: 333333, mode: "percent", value: 15 }).total;
    expect(total).toBe(283333.05);
    expect(resolvePayments({ mode: "cash", total, methods }).payments).toEqual([
      { method_id: "m-cash", amount: 283333.05 },
    ]);
    expect(resolvePayments({ mode: "card", total, methods }).payments).toEqual([
      { method_id: "m-card", amount: 283333.05 },
    ]);
    expect(
      resolvePayments({ mode: "split", total, methods, splitAmounts: { "m-cash": "200000", "m-card": "83333.05" } }).payments,
    ).toEqual([
      { method_id: "m-cash", amount: 200000 },
      { method_id: "m-card", amount: 83333.05 },
    ]);
    // اختلاف ۰٫۰۲ تومان (بیش از تلورانس ۰٫۰۱) رد می‌شود
    expect(
      resolvePayments({ mode: "split", total, methods, splitAmounts: { "m-cash": "200000", "m-card": "83333.03" } }).error,
    ).toBeTruthy();
  });
});

describe("رتبه‌بندی پرفروش‌ها", () => {
  const active = new Map([["p1", "اسپرسو"], ["p2", "لاته"], ["p3", "کیک"]]);
  it("بر اساس تعداد فروش رتبه‌بندی می‌کند و محصولات غیرفعال/بدون شناسه را حذف می‌کند", () => {
    const rows = rankTopSellers(
      [
        { product_id: "p1", quantity: 3 },
        { product_id: "p2", quantity: 5 },
        { product_id: "p1", quantity: 4 },
        { product_id: "p3", quantity: 2 },
        { product_id: "p4", quantity: 100 }, // غیرفعال: در نقشه محصولات فعال نیست
        { product_id: null, quantity: 50 },
      ],
      active,
      8,
    );
    expect(rows.map((r) => [r.name, r.quantity])).toEqual([["اسپرسو", 7], ["لاته", 5], ["کیک", 2]]);
  });

  it("محدودیت تعداد و ورودی خالی", () => {
    expect(rankTopSellers([], active)).toEqual([]);
    expect(rankTopSellers([{ product_id: "p1", quantity: 1 }, { product_id: "p2", quantity: 2 }], active, 1)).toHaveLength(1);
  });
});

describe("قرارداد پیاده‌سازی UI/سرور برای تغییرات POS و خرید", () => {
  const orderForm = read("src/app/(app)/orders/order-form.tsx");
  const orderActions = read("src/app/(app)/orders/actions.ts");
  const ordersPage = read("src/app/(app)/orders/page.tsx");
  const purchaseForm = read("src/app/(app)/purchases/purchase-form.tsx");
  const purchasePage = read("src/app/(app)/purchases/page.tsx");
  const purchaseActions = read("src/app/(app)/purchases/actions.ts");
  const inventoryPage = read("src/app/(app)/inventory/page.tsx");
  const inventoryActions = read("src/app/(app)/inventory/actions.ts");
  const navigation = read("src/lib/navigation.ts");
  const migration = lower("supabase/migrations/20261218090000_pos_purchase_enhancements.sql");

  it("فیلد ثبت‌کننده از UI سفارش حذف شده و سرور p_created_by را همیشه خالی می‌فرستد", () => {
    expect(orderForm).not.toContain("ثبت‌کننده");
    expect(orderForm).not.toContain("createdBy");
    expect(orderActions).not.toMatch(/p_created_by\s*:\s*user/);
    expect(orderActions).toContain("p_created_by: null");
    // بازخورد کاربر: نام ثبت‌کننده در هیچ بخشی نمایش داده نمی‌شود (نه در خلاصه ردیف، نه در صفحه)
    const orderRow = read("src/app/(app)/orders/order-row.tsx");
    expect(orderRow).not.toContain("createdByName");
    expect(orderRow).not.toContain("ثبت:");
    expect(ordersPage).not.toContain("created_by");
  });

  it("POS دارای پرفروش‌ها، تقسیم دنگی و تخفیف درصدی است و شناسه دیتابیس به کاربر نشان نمی‌دهد", () => {
    expect(orderForm).toContain("پرفروش‌ها");
    expect(orderForm).toContain("تقسیم دنگی");
    expect(orderForm).toContain("تخفیف درصدی");
    expect(ordersPage).toContain("get_top_selling_products");
    expect(orderActions).not.toContain("status=created&no=");
    expect(ordersPage).not.toContain("createdNo");
  });

  it("اعتبارسنجی تخفیف و جمع پرداخت در Server Action انجام می‌شود", () => {
    expect(orderActions).toContain("computeOrderDiscount");
    expect(orderActions).toContain("Math.abs(totalPaid - finalTotal) > 0.001");
    expect(orderForm).toContain('discountText === "" ? 0 : Number(discountText)');
    expect(orderActions).toContain("Number.isFinite(amount)");
    expect(orderActions).toContain("Number(rawDiscount)");
  });

  it("خرید به سبک POS است و انتخاب/مدیریت تأمین‌کننده از UI حذف شده است", () => {
    expect(purchaseForm).toContain("اقلام خرید");
    expect(purchaseForm).not.toContain("supplierId");
    expect(purchaseForm).not.toContain("تأمین‌کننده");
    expect(purchasePage).not.toContain("createSupplierAction");
    expect(purchasePage).not.toContain("تأمین‌کننده جدید");
    expect(inventoryPage).not.toContain("supplierId");
    expect(inventoryActions).not.toMatch(/default_supplier_id\s*:/);
    expect(navigation).not.toContain("خرید و تأمین‌کنندگان");
    expect(navigation).toContain('label: "خرید"');
    // سازگاری RPC فعلی: تأمین‌کننده nullable است و داده قبلی حفظ می‌شود
    expect(purchaseActions).toContain("p_supplier_id: isUuid(supplierRaw) ? supplierRaw : null");
    expect(purchaseActions).toContain("supabase.rpc(\"create_purchase\"");
  });

  it("هر قلم سبد خرید «مبلغ کل» دارد و قیمت واحد خودکار حساب می‌شود", () => {
    expect(purchaseForm).toContain("مبلغ کل قلم (تومان)");
    expect(purchaseForm).toContain("updateLineTotal");
    expect(purchaseForm).toContain("updateLinePrice");
    expect(purchaseForm).toContain("linePriceFromTotal(");
    expect(purchaseForm).toContain("lineTotalFromPrice(");
    expect(purchaseForm).toContain("recomputeLineTotal");
  });

  it("پس از ثبت موفق سفارش، سبد POS به حالت اول برمی‌گردد (جلوگیری از ثبت تکراری)", () => {
    const orderForm = read("src/app/(app)/orders/order-form.tsx");
    expect(orderForm).toContain("resetFormAfterSuccess");
    // اکشن بدون redirect پاسخ مستقیم می‌دهد (بدون رندر دوباره کل صفحه)
    expect(orderForm).not.toContain("status=created");
    expect(orderForm).toContain("toast.success");
    expect(orderForm).toContain("setCart([])");
    expect(orderForm).toContain('tokenRef.current = ""');
    expect(orderForm).toContain("submittingRef.current = false");
    expect(orderForm).toContain("setSplitAmounts({})");
    const orderActions = read("src/app/(app)/orders/actions.ts");
    expect(orderActions).not.toContain('redirect("/orders');
    expect(orderActions).toContain('actionSuccess("سفارش با موفقیت ثبت شد.")');
  });

  it("RPC پرفروش‌ها فقط سفارش‌های پرداخت‌شده و محصولات فعال را برمی‌گرداند و برای admin/staff مجاز است", () => {
    expect(migration).toContain("o.status = 'paid'");
    expect(migration).toContain("p.is_active");
    expect(migration).toContain("p.deleted_at is null");
    expect(migration).toContain("if not (public.is_admin() or public.is_staff()) then");
    expect(migration).toContain("revoke all on function public.get_top_selling_products");
    expect(migration).toContain("grant execute on function public.get_top_selling_products(integer) to authenticated, service_role;");
    expect(migration).toContain("limit greatest(least(coalesce(p_limit, 8), 20), 1)");
  });

  it("ستون دسته‌بندی مواد اولیه افزایشی است و دسته‌های خرید مقداردهی می‌شوند", () => {
    expect(migration).toContain("add column if not exists category text not null default 'عمومی'");
    expect(migration).toContain("grant select (category) on public.ingredients to authenticated;");
    expect(migration).toContain("قهوه و نوشیدنی گرم");
    expect(migration).toContain("لبنیات");
    expect(migration).toContain("مواد شیرینی‌پزی");
    expect(migration).toContain("where i.name = any(v.names)");
    // هیچ حذف داده یا حذف جدول تأمین‌کنندگان در مهاجرت نیست
    expect(migration).not.toMatch(/delete\s+from/);
    expect(migration).not.toMatch(/drop\s+table/);
  });

  it("اعتبارسنجی تخفیف در تابع create_order پایگاه داده نیز قفل شده است", () => {
    const fn = migration.slice(migration.indexOf("create or replace function public.create_order"));
    expect(fn).toContain("if v_discount < 0 then");
    expect(fn).toContain("raise exception 'مبلغ تخفیف نامعتبر است'");
    expect(fn).toContain("if v_discount > v_subtotal + 0.001 then");
    expect(fn).toContain("raise exception 'مبلغ تخفیف بیشتر از جمع سفارش است'");
    expect(fn).toContain("set subtotal = v_subtotal, discount_amount = v_discount");
    expect(fn).toContain("then p_created_by else auth.uid() end");
    expect(fn).toContain("v_paid > v_total + 0.001");
    expect(fn).toContain("p_client_token");
    expect(fn).toContain("select id into v_existing from public.orders where client_token = p_client_token;");
    expect(fn).toContain("exception when unique_violation then");
  });

  it("ثبت خرید همچنان میانگین موزون را به‌روز و بهای تمام‌شده محصولات را بازمحاسبه می‌کند", () => {
    const sql = lower("supabase/migrations/20261217090000_full_features.sql");
    const fn = sql.slice(sql.indexOf("create or replace function public.create_purchase"));
    expect(fn).toMatch(/\(v_old_qty \* coalesce\(v_ing\.average_cost, 0\)\) \+ \(v_quantity \* v_unit_price\)/);
    expect(fn).toContain("perform public._recalc_product_costs_internal();");
    expect(fn).toContain("v_quantity := round(coalesce((v_item ->> 'quantity')::numeric, 0), 3)");
    expect(fn).toContain("v_unit_price := round(coalesce((v_item ->> 'unit_price')::numeric, 0), 4)");
  });
});
