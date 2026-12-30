import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * قرارداد بازخورد تست Production (۱۴۰۵/۰۹/۲۹):
 *  1) حفظ اطلاعات فرم خرید بعد از خطا
 *  2) تاریخ شمسی خرید + مبلغ پرداختی وابسته به مبلغ فاکتور
 *  3) روش پرداخت «کارت به کارت» و ترتیب کارت‌خوان اول
 *  4) ضایعات محصولات فروشی
 *  5) ویرایش/حذف خرید (فقط مدیر) در Migration
 */
const read = (rel: string) => readFileSync(path.join(process.cwd(), rel), "utf8");
const migration = read("supabase/migrations/20261220090000_payment_waste_purchase_manage.sql").toLowerCase();

describe("مهاجرت ۲۰۲۶۱۲۲۰۰۹۰۰۰۰ — روش پرداخت، ضایعات محصول، ویرایش/حذف خرید", () => {
  it("روش «کارت به کارت» اضافه و ترتیب: کارت‌خوان، نقدی، کارت به کارت، سایر", () => {
    expect(migration).toContain("insert into public.payment_methods (name, code, sort_order)");
    expect(migration).toContain("'کارت به کارت', 'bank_transfer', 3");
    expect(migration).toContain("on conflict (code) do nothing");
    expect(migration).toContain("set sort_order = 1 where code = 'card'");
    expect(migration).toContain("set sort_order = 2 where code = 'cash'");
    expect(migration).toContain("set sort_order = 3 where code = 'bank_transfer'");
    expect(migration).toContain("set sort_order = 4 where code = 'other'");
  });

  it("ضایعات محصول فروشی: ستون product_id و برداشتن NOT NULL از ingredient_id بدون حذف داده", () => {
    expect(migration).toContain("add column if not exists product_id uuid references public.products");
    expect(migration).toContain("alter column ingredient_id drop not null");
    expect(migration).toContain("waste_records_target_check");
    expect(migration).toContain("ingredient_id is not null or product_id is not null");
    expect(migration).toContain("idx_waste_records_product");
    expect(migration).not.toMatch(/drop\s+table/);
    expect(migration).not.toMatch(/truncate/);
    // حذف فقط شامل ردیف فاکتور خرید (توابع ویرایش/حذف) است؛ هیچ جدول یا رکورد
    // انبار/محصول/مواد اولیه/هزینه حذف نمی‌شود
    expect(migration).not.toMatch(/delete\s+from\s+public\.(waste_records|ingredients|products|expense|payment_methods|suppliers)/);
    expect(migration).toContain("delete from public.purchases where id = p_purchase_id");
    // رکوردهای قدیمی (دارای ingredient_id) همچنان معتبرند
    expect(migration).not.toContain("alter column ingredient_id set not null");
  });

  it("ویرایش مشخصات خرید: فقط مدیر، اعتبارسنجی مبلغ/روش و ثبت Audit", () => {
    const start = migration.indexOf("create or replace function public.update_purchase_details");
    const end = migration.indexOf("revoke all on function public.update_purchase_details");
    const fn = migration.slice(start, end);
    expect(fn).toContain("if not public.is_admin() then");
    expect(fn).toContain("مبلغ پرداختی بیشتر از مبلغ نهایی فاکتور است");
    expect(fn).toContain("روش پرداخت معتبر نیست");
    expect(fn).toContain("برای پرداخت، روش پرداخت را انتخاب کنید");
    expect(fn).toContain("'update', 'purchase'");
    expect(fn).toContain("jsonb_build_object(");
    // اقلام و موجودی در این تابع دست نمی‌خورد
    expect(fn).not.toContain("_add_stock");
    expect(fn).not.toContain("_consume_stock");
    expect(fn).not.toContain("purchase_items");
    expect(migration).toContain("revoke all on function public.update_purchase_details");
    expect(migration).toContain("grant execute on function public.update_purchase_details(uuid, date, text, text, numeric, uuid) to authenticated, service_role;");
  });

  it("حذف خرید: فقط مدیر، دلیل الزامی، برگرداندن موجودی با جلوگیری از منفی و اصلاح میانگین", () => {
    const fn = migration.slice(migration.indexOf("create or replace function public.delete_purchase"));
    expect(fn).toContain("if not public.is_admin() then");
    expect(fn).toContain("دلیل حذف خرید الزامی است");
    expect(fn).toContain("برای حذف این خرید کافی نیست");
    expect(fn).toContain("perform public._consume_stock(");
    expect(fn).toContain("v_old_qty * coalesce(v_ing.average_cost, 0) - v_remaining * coalesce(v_item.unit_price, 0)");
    expect(fn).toContain("greatest(v_value, 0) / v_new_qty");
    expect(fn).toContain("delete from public.purchases where id = p_purchase_id");
    expect(fn).toContain("'delete', 'purchase'");
    expect(fn).toContain("perform public._recalc_product_costs_internal(");
    expect(fn).toContain("for update");
    expect(migration).toContain("revoke all on function public.delete_purchase");
    expect(migration).toContain("grant execute on function public.delete_purchase(uuid, text) to authenticated, service_role;");
  });

  it("هیچ سیاست RLS جدیدی برای anon ساخته نمی‌شود", () => {
    expect(migration).not.toMatch(/create policy[^;]+to anon/);
    expect(migration).not.toMatch(/create policy[^;]+to public/);
  });
});

describe("فرم خرید — حفظ اطلاعات بعد از خطا و تاریخ شمسی", () => {
  const form = read("src/app/(app)/purchases/purchase-form.tsx");

  it("پیش‌نویس سبد در sessionStorage ذخیره و بعد از خطا بازیابی می‌شود", () => {
    expect(form).toContain('const DRAFT_KEY = "tak.purchase.draft"');
    expect(form).toContain("sessionStorage.setItem");
    expect(form).toContain("sessionStorage.getItem");
    expect(form).toContain("useSyncExternalStore"); // بازیابی امن بدون ناهماهنگی هیدریشن
    expect(form).toContain("status === \"created\""); // پاک‌سازی بعد از ثبت موفق
    expect(form).toContain("urlError");
  });

  it("تاریخ خرید به جای type=date از ورودی شمسی استفاده می‌کند", () => {
    expect(form).toContain("JalaliDateInput");
    expect(form).toContain('name="purchaseDate"');
    expect(form).not.toContain('type="date"');
  });

  it("مبلغ پرداختی از مبلغ فاکتور پیروی می‌کند و با «نسیه» صفر می‌شود", () => {
    expect(form).toContain("paidOverride");
    expect(form).toContain("methodId ? String(finalTotal) : \"0\"");
    expect(form).toContain("setPaidContext");
  });

  it("پیش‌فرض روش پرداخت اولین روش فهرست (کارت‌خوان) است و خطای سرور کنار دکمه ثبت هم نمایش داده می‌شود", () => {
    expect(form).toContain("useState(paymentMethods[0]?.id ?? \"\")");
    expect(form).toContain("FormError"); // پیام خطای استاندارد (role=alert داخل FormError)
    expect(form).toContain("formRef.current?.requestSubmit()");
    // دکمه ثبت برجسته (شفافیت کلیک)
    expect(form).toContain("shadow-lg");
  });
});

describe("ضایعات محصولات فروشی", () => {
  const wasteForm = read("src/app/(app)/waste/waste-form.tsx");
  const wasteActions = read("src/app/(app)/waste/actions.ts");
  const wastePage = read("src/app/(app)/waste/page.tsx");

  it("فرم بین ماده اولیه و محصول فروشی سوییچ دارد", () => {
    expect(wasteForm).toContain("targetType");
    expect(wasteForm).toContain("محصولات فروشی");
    expect(wasteForm).toContain('name="productId"');
    expect(wasteForm).toContain("بهای تمام‌شده");
  });

  it("ثبت ضایعات محصول: بدون کسر موجودی، با unit_cost از بهای تمام‌شده و Audit", () => {
    expect(wasteActions).toContain('targetType === "product"');
    expect(wasteActions).toContain("cost_cache");
    expect(wasteActions).toContain("ingredient_id: null");
    expect(wasteActions).toContain("product_id: productId");
    expect(wasteActions).toContain('entityType: "waste"');
    expect(wasteActions).toContain("created-product");
    // مسیر ماده اولیه قبلی حفظ شده است
    expect(wasteActions).toContain('rpc("record_waste"');
  });

  it("صفحه نام محصولات را در تاریخچه نمایش می‌دهد و با محیط بدون مهاجرت fallback دارد", () => {
    expect(wastePage).toContain("products(name)");
    expect(wastePage).toContain("wasteFallback");
    expect(wastePage).toContain("targetName");
    expect(wastePage).toContain("محصول");
    expect(wastePage).toContain("WasteForm");
  });
});

describe("مصرف پرسنل — بخش جداگانه در صفحه ضایعات", () => {
  const wasteForm = read("src/app/(app)/waste/waste-form.tsx");
  const wasteActions = read("src/app/(app)/waste/actions.ts");
  const wastePage = read("src/app/(app)/waste/page.tsx");

  it("فرم اختصاصی: دسته قفل روی staff بدون چیپ دسته + فیلد مصرف‌کننده اختیاری", () => {
    // قفل دسته با پراپ جدید (بدون تغییر اکشن — همان قرارداد ثبت فعلی)
    expect(wasteForm).toContain("lockedCategory");
    expect(wasteForm).toContain("useState(lockedCategory ?? \"spoiled\")");
    expect(wasteForm).toContain("{lockedCategory ? null : (");
    expect(wasteForm).not.toContain('code: "staff"'); // چیپ دسته از فرم اصلی حذف شد
    expect(wasteForm).toContain('href="#staff-consumption"'); // hint در فرم اصلی به کارت لینک می‌کند
    // فیلد مصرف‌کننده = همان reason با برچسب جدید (متن آزاد؛ خالی → برچسب دسته)
    expect(wasteForm).toContain("مصرف‌کننده (اختیاری)");
    expect(wasteForm).toContain("submitLabel");
    expect(wastePage).toContain('lockedCategory="staff"');
    expect(wastePage).toContain('submitLabel="ثبت مصرف پرسنل"');
    expect(wastePage).toContain('id="staff-consumption"');
  });

  it("لیست مستقل staff؛ تاریخچه اصلی بدون staff؛ جمع‌های کلی همه دسته‌ها را می‌بینند", () => {
    expect(wastePage).toContain('w.category === "staff"');
    expect(wastePage).toContain('w.category !== "staff"');
    expect(wastePage).toContain('label: "مصرف‌کننده"');
    expect(wastePage).toContain("formatNumber(historyWaste.length)"); // شمارنده تاریخچه از ردیف‌های غیرstaff
    expect(wastePage).toContain("const staffTotal = staffWaste.reduce"); // جمع هزینه جدا
    // کارت «جمع هزینه ضایعات» و byCat از کل رکوردها (شامل staff) — بدون تفکیک
    expect(wastePage).toContain("const totalCost = waste.reduce");
    expect(wastePage).toContain("const byCat = CATS.map");
    // اکشن ثبت دست نخورده: همان قرارداد قبلی (دلیل اختیاری + برچسب دسته)
    expect(wasteActions).toContain("reasonInput.length >= 2 ? reasonInput : CATEGORY_LABELS[category]");
    expect(wasteActions).toContain('rpc("record_waste"');
    expect(wasteActions).toContain('staff: "مصرف پرسنل"');
  });
});

describe("تاریخچه خرید — ویرایش و حذف", () => {
  const page = read("src/app/(app)/purchases/page.tsx");
  const actions = read("src/app/(app)/purchases/actions.ts");
  const rows = read("src/app/(app)/purchases/purchase-rows.tsx");

  it("اکشن‌های ویرایش/حذف فقط برای مدیر با پیام فارسی خطا دارند", () => {
    expect(actions).toContain("updatePurchaseDetailsAction");
    expect(actions).toContain("deletePurchaseAction");
    expect(actions).toContain("requireAdminAction()"); // گارد مشترک (جایگزین چک دستی نقش)
    expect(actions).toContain('rpc("update_purchase_details"');
    expect(actions).toContain('rpc("delete_purchase"');
    expect(actions).toContain("دلیل حذف خرید الزامی است");
  });

  it("ردیف‌های تاریخچه فرم ویرایش و حذف با تأیید دارند", () => {
    expect(rows).toContain("updatePurchaseDetailsAction");
    expect(rows).toContain("ConfirmActionForm");
    expect(rows).toContain("ویرایش مشخصات");
    expect(rows).toContain("JalaliDateInput");
    // پیام موفقیت حذف ActionState اکشن است (toast) نه بنر صفحه
    expect(actions).toContain("deleted:");
  });

  it("ردیف‌های برگشت‌شده (مبلغ صفر با پرداختی) برچسب شفاف می‌گیرند", () => {
    expect(page).toContain("fullyReturned");
    expect(page).toContain("پس از برگشت کامل");
  });
});

describe("دکمه‌های پرداخت POS", () => {
  const orderForm = read("src/app/(app)/orders/order-form.tsx");
  const paymentPlan = read("src/lib/orders/payment-plan.ts");

  it("گزینه «کارت به کارت» به روش‌های پرداخت POS اضافه شده", () => {
    expect(orderForm).toContain("کارت به کارت");
    expect(orderForm).toContain('"transfer"');
    expect(paymentPlan).toContain('"transfer"');
    expect(paymentPlan).toContain("bank_transfer");
  });
});

describe("داشبورد — صفحه اصلی با اطلاعات روز", () => {
  const dashboard = read("src/app/(app)/page.tsx");
  const reports = read("src/lib/data/reports.ts");
  const sidebar = read("src/components/layout/sidebar.tsx");
  const mobileNav = read("src/components/layout/mobile-nav.tsx");

  it("کارت‌های فروش روز، خرید روز و کمبودهای انبار در داشبورد هستند", () => {
    expect(dashboard).toContain("خرید امروز");
    expect(dashboard).toContain("purchasesByDay");
    expect(dashboard).toContain("کمبودهای انبار");
    expect(dashboard).toContain("lowStockItems");
    expect(dashboard).toContain("فروش امروز");
    expect(dashboard).toContain("lg:grid-cols-5");
  });

  it("گزارش‌ها خرید روز و فهرست کمبود انبار را محاسبه می‌کنند", () => {
    expect(reports).toContain("purchasesByDay");
    expect(reports).toContain("purchasesByDay[p.purchase_date]");
    expect(reports).toContain("lowStockItems");
    expect(reports).toContain("sort((a, b) => a.quantity - b.quantity)"); // کم‌موجودی‌ترین اول
  });

  it("داشبورد در Sidebar و منوی موبایل آیتم اول و مستقل (بدون گروه) است", () => {
    expect(sidebar).toContain("dashboardNavItem");
    expect(sidebar).toContain('role !== "staff" && role !== "guest"');
    expect(mobileNav).toContain("dashboardNavItem");
    const navigation = read("src/lib/navigation.ts");
    expect(navigation).toContain("export const dashboardNavItem");
    // داشبورد دیگر داخل هیچ گروهی نیست (فقط در تعریف مستقلش href: "/" دارد)
    const groupsOnly = navigation.slice(
      navigation.indexOf("export const navGroups"),
      navigation.indexOf("export const allNavItems"),
    );
    expect(groupsOnly).not.toContain('href: "/"');
  });
});
