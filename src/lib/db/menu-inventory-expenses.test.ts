import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * قرارداد Migration جدید (منو/انبار/هزینه) + قرارداد کدهای مرتبط.
 * بدون نیاز به پایگاه داده زنده؛ فقط متن SQL و منابع مرتبط.
 */
const read = (rel: string) => readFileSync(path.join(process.cwd(), rel), "utf8");
const migration = read("supabase/migrations/20261219090000_menu_inventory_expenses.sql").toLowerCase();

describe("مهاجرت ۲۰۲۶۱۲۱۹۰۹۰۰۰۰ — افزایشی و غیرمخرب", () => {
  it("ستون عنوان هزینه بدون دست زدن به رکوردهای قبلی اضافه می‌شود", () => {
    expect(migration).toContain("add column if not exists title text");
    expect(migration).not.toMatch(/drop\s+table/);
    expect(migration).not.toMatch(/delete\s+from/);
    expect(migration).not.toMatch(/truncate/);
  });

  it("دسته‌های جدید هزینه insert و kind دسته‌های قدیمی اصلاح می‌شود (بدون حذف)", () => {
    expect(migration).toContain("on conflict (code) do nothing");
    for (const code of ["materials", "operating", "ads", "supplies", "capital"]) {
      expect(migration, code).toContain(`'${code}'`);
    }
    expect(migration).toContain("set kind = 'fixed'");
    expect(migration).toContain("where code in ('rent', 'salary')");
    expect(migration).toContain("set kind = 'variable'");
    // دسته تعمیرات فقط تغییر نام نمایشی دارد؛ کد و رکوردها دست‌نخورده می‌مانند
    expect(migration).toContain("where code = 'repair' and name = 'تعمیرات'");
  });

  it("تاریخ واقعی حرکت انبار با backfill از created_at ساخته می‌شود", () => {
    expect(migration).toContain("add column if not exists occurred_at timestamptz");
    expect(migration).toContain("set occurred_at = created_at");
    expect(migration).toContain("where occurred_at is null");
    expect(migration).toContain("alter column occurred_at set not null");
  });

  it("تابع اصلاح موجودی با تاریخ: مدیر، دلیل، جلوگیری از صفر و ثبت occurred_at", () => {
    const fn = migration.slice(migration.indexOf("create or replace function public.adjust_inventory_dated"));
    expect(fn).toContain("if not public.is_admin() then");
    expect(fn).toContain("مقدار اصلاح نمی‌تواند صفر باشد");
    expect(fn).toContain("دلیل اصلاح موجودی الزامی است");
    expect(fn).toContain("perform public._add_stock(");
    expect(fn).toContain("perform public._consume_stock(");
    expect(fn).toContain("set occurred_at = (v_date::timestamp + time '12:00') at time zone 'asia/tehran'");
    expect(fn).toContain("'adjust'");
    expect(migration).toContain("revoke all on function public.adjust_inventory_dated");
    expect(migration).toContain("grant execute on function public.adjust_inventory_dated(uuid, numeric, text, date) to authenticated, service_role;");
    // نسخه قبلی adjust_inventory حذف نشده است
    expect(migration).not.toMatch(/drop function if exists public\.adjust_inventory\(/);
  });

  it("ساخت سریع ماده اولیه: admin/staff، جلوگیری از نام تکراری، بدون حذف داده", () => {
    const fn = migration.slice(migration.indexOf("create or replace function public.quick_create_ingredient"));
    expect(fn).toContain("if not (public.is_admin() or public.is_staff()) then");
    expect(fn).toContain("lower(btrim(i.name)) = lower(v_name)");
    expect(fn).toContain("raise exception 'ماده اولیه تکراری است'");
    expect(fn).toContain("p_unit not in ('g', 'ml', 'unit')");
    expect(fn).toContain("insert into public.ingredients");
    expect(fn).toContain("insert into public.audit_logs");
    expect(migration).toContain("revoke all on function public.quick_create_ingredient");
    expect(migration).toContain("grant execute on function public.quick_create_ingredient(text, text, text, numeric) to authenticated, service_role;");
  });

  it("ایندکس‌های کوئری‌های پرکاربرد با if not exists اضافه می‌شوند", () => {
    for (const idx of [
      "idx_orders_status_placed",
      "idx_inventory_movements_type_created",
      "idx_expenses_category",
      "idx_expenses_date_category",
      "idx_purchase_items_ingredient",
      "idx_products_active_name",
      "idx_inventory_movements_occurred",
    ]) {
      expect(migration, idx).toContain(idx);
    }
    expect(migration).toContain("create index if not exists");
    // ایندکس‌های partial باید شرط داشته باشند تا داده قدیمی را در بر نگیرند
    expect(migration).toContain("where deleted_at is null");
  });

  it("هیچ سیاست RLS جدیدی برای anon ساخته نمی‌شود", () => {
    expect(migration).not.toMatch(/create policy[^;]+to anon/);
    expect(migration).not.toMatch(/create policy[^;]+to public/);
  });
});

describe("کدهای وابسته — قرارداد رفتاری", () => {
  it("داشبورد از یک بار خواندن مشترک استفاده می‌کند (نه سه بار loadSalesReport)", () => {
    const reports = read("src/lib/data/reports.ts");
    const dashboard = read("src/app/(app)/page.tsx");
    expect(reports).toContain("export async function loadDashboardReports");
    expect(reports).toContain("const rows = await fetchReportRows(fromKey, today);");
    expect(dashboard).toContain("loadDashboardReports");
    expect(dashboard).not.toContain("loadSalesReport(");
    // خریدها همراه با اقلام (embedded) خوانده می‌شوند — بدون کوئری دوم
    expect(reports).toContain("purchase_items(quantity, unit_price, returned_quantity)");
    expect(reports).toContain("purchasesReturns");
  });

  it("بخش «سفارش‌های اخیر» سایدبار اقلام/پرداخت‌ها را همراه سفارش می‌خواند (بدون N+1)", () => {
    // لیست سفارش‌ها از صفحه /orders به بخش سایدبار (layout) منتقل شده است
    const recentOrders = read("src/components/layout/recent-orders.tsx");
    expect(recentOrders).toContain("order_items(id, order_id, product_name, quantity, unit_price, line_total, note)");
    expect(recentOrders).toContain("order_payments(order_id, method_id, amount)");
    expect(recentOrders).not.toContain('db.from("order_items").select("id, order_id');
    // صفحه سفارش‌ها دیگر لیست سفارش‌ها را نمی‌خواند (فقط صندوق فروش)
    const ordersPage = read("src/app/(app)/orders/page.tsx");
    expect(ordersPage).not.toContain("order_items(");
  });

  it("هزینه‌ها: عنوان، تاریخ شمسی، ویرایش/حذف با Audit و بدون دوباره‌شماری خرید", () => {
    const actions = read("src/app/(app)/expenses/actions.ts");
    const page = read("src/app/(app)/expenses/page.tsx");
    expect(actions).toContain('entityType: "expense"');
    expect(actions).toContain('action: "update"');
    expect(actions).toContain('action: "delete"');
    expect(actions).toContain("before,");
    expect(actions).toContain("resolveCategoryId");
    expect(actions).toContain('formText(formData, "title", 120)');
    expect(page).toContain("بدون دوباره‌شماری");
    expect(page).toContain("ExpenseForm");
    expect(page).toContain("ConfirmActionForm");
    // خریدها در هزینه‌ها فقط «نمایش» می‌شوند؛ هیچ درجی در expenses وجود ندارد
    expect(actions).not.toContain('from("expenses").insert');
    expect(actions).toContain('from("expenses")');
  });

  it("انبار: اصلاح موجودی با تاریخ شمسی و پیش‌نمایش نهایی در کلاینت", () => {
    const actions = read("src/app/(app)/inventory/actions.ts");
    const page = read("src/app/(app)/inventory/page.tsx");
    const adjust = read("src/app/(app)/inventory/adjust-form.tsx");
    expect(actions).toContain("adjust_inventory_dated");
    // قرارداد استاندارد: فیلد پنهان JalaliDateInput کلید میلادی ISO می‌فرستد و
    // سرور فقط اعتبارسنجی می‌کند (تبدیل دوباره ممنوع — علت باگ «تاریخ شمسی معتبر نیست»)
    expect(actions).toContain("/^\\d{4}-\\d{2}-\\d{2}$/");
    expect(actions).not.toContain("jalaliInputToGregorianKey");
    expect(actions).toContain("currentQty + delta < 0");
    expect(adjust).toContain("مقدار نهایی پس از اصلاح");
    expect(adjust).toContain("JalaliDateInput");
    expect(adjust).toContain("موجودی نمی‌تواند منفی شود");
    // کارت اصلاح موجودی (Collapsible) فرم را در خود دارد
    expect(page).toContain("AdjustCard");
    expect(page).toContain("occurred_at");
    // فیلدهای مبهم قبلی (نوع بسته/تعداد بسته/انقضا) از فرم اصلاح حذف شده‌اند
    expect(adjust).not.toContain("packagingType");
    expect(adjust).not.toContain("unitCount");
  });

  it("خرید: افزودن قلم جدید در همان لحظه با جلوگیری از نام تکراری", () => {
    const form = read("src/app/(app)/purchases/purchase-form.tsx");
    const actions = read("src/app/(app)/purchases/actions.ts");
    expect(form).toContain("افزودن قلم جدید");
    expect(form).toContain("quickCreateIngredientAction");
    expect(form).toContain("ثبت و افزودن به سبد");
    expect(actions).toContain('rpc("quick_create_ingredient"');
    expect(actions).toContain("ماده اولیه‌ای با همین نام قبلاً ثبت شده است.");
  });

  it("مواد اولیه و محصولات منو کاملاً جدا هستند (مواد اولیه در products دیده نمی‌شود)", () => {
    const productsPage = read("src/app/(app)/products/page.tsx");
    const ingredientsPage = read("src/app/(app)/ingredients/page.tsx");
    const recipesPage = read("src/app/(app)/recipes/page.tsx");
    expect(productsPage).not.toContain('from("ingredients")');
    expect(ingredientsPage).toContain('from("ingredients")');
    expect(ingredientsPage).not.toContain('from("products")');
    // رسپی فقط محصولات منو را فهرست می‌کند و مواد اولیه را از جدول جدا انتخاب می‌کند
    expect(recipesPage).toContain('db.from("products")');
    expect(recipesPage).toContain('db.from("ingredients")');
    expect(recipesPage).toContain("افزودن ماده اولیه");
  });

  it("منوی کناری: گروه‌های بازشونده، بازشدن خودکار، حالت جمع‌شده و موبایل", () => {
    const sidebar = read("src/components/layout/sidebar.tsx");
    const mobileNav = read("src/components/layout/mobile-nav.tsx");
    expect(sidebar).toContain("aria-expanded");
    expect(sidebar).toContain("grid-rows-[1fr]");
    expect(sidebar).toContain("grid-rows-[0fr]");
    expect(sidebar).toContain("SIDEBAR_COLLAPSED_KEY");
    expect(sidebar).toContain("localStorage");
    expect(sidebar).toContain("compact={collapsed}");
    expect(sidebar).toContain("setPrevPathname"); // باز شدن خودکار گروه فعال هنگام جابه‌جایی
    expect(mobileNav).toContain("NavGroupSections"); // همان آکاردئون در موبایل
  });
});
