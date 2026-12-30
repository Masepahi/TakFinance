import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * قرارداد صفحه اختصاصی «سفارش‌های اخیر» (بازخورد کاربر):
 *  - از سایدبار/کشوی موبایل حذف شد و صفحهٔ مستقل در گروه «مالی و گزارش‌ها» است
 *  - صفحه با کارت‌های KPI خودش و ردیف‌های کامل سفارش (OrderRow) رندر می‌شود
 *  - صفحه ثبت سفارش فقط صندوق فروش می‌ماند
 *  - خلاصه ردیف: وضعیت/نوع/تاریخ/مبلغ — بدون order_no و بدون «ثبت: نام»
 */
const read = (rel: string) => readFileSync(path.join(process.cwd(), rel), "utf8");

describe("صفحه «سفارش‌های اخیر» — کامپوننت سرور", () => {
  const page = read("src/app/(app)/recent-orders/page.tsx");

  it("گارد نشست، دسترسی مدیر/کارمند و کوئری یکپارچه با سقف تعداد", () => {
    expect(page).toContain("requireStaffOrAdminPage");
    expect(page).toContain("isAdmin ? getAdminClient()");
    expect(page).toContain("RECENT_LIMIT = 40");
    expect(page).toContain(".limit(RECENT_LIMIT)");
    expect(page).toContain("order_items(id, order_id, product_name, quantity, unit_price, line_total, note)");
    expect(page).toContain("order_payments(id, order_id, method_id, amount)");
    expect(page).not.toContain('db.from("order_items").select("id, order_id');
  });

  it("صفحه با کارت‌های خودش (KPI) و ردیف‌های کامل سفارش رندر می‌شود", () => {
    expect(page).toContain("<PageHeader");
    expect(page).toContain("KpiCard");
    expect(page).toContain("جمع پرداخت‌شده");
    expect(page).toContain("<OrderRow");
  });

  it("شناسه فنی سفارش و نام ثبت‌کننده در این صفحه نمایش داده نمی‌شود", () => {
    expect(page).not.toContain("order_no");
    expect(page).not.toContain("created_by");
    expect(page).not.toContain("orderNo");
    expect(page).not.toContain("createdByName");
  });
});

describe("جای‌گیری ناوبری و حذف بخش از پوسته", () => {
  const navigation = read("src/lib/navigation.ts");
  const sidebar = read("src/components/layout/sidebar.tsx");
  const mobileNav = read("src/components/layout/mobile-nav.tsx");
  const layout = read("src/app/(app)/layout.tsx");

  it("آیتم منو در گروه «مالی و گزارش‌ها» و مجاز برای کارمند", () => {
    expect(navigation).toContain('href: "/recent-orders"');
    const financeGroupStart = navigation.indexOf('title: "مالی و گزارش‌ها"');
    const recentOrdersHref = navigation.indexOf('href: "/recent-orders"');
    const financeGroupEnd = navigation.indexOf('title: "مدیریت سیستم"');
    expect(recentOrdersHref).toBeGreaterThan(financeGroupStart);
    expect(recentOrdersHref).toBeLessThan(financeGroupEnd);
    expect(navigation).toContain('"/recent-orders"]');
  });

  it("سایدبار و کشوی موبایل دیگر بخش «سفارش‌های اخیر» ندارند", () => {
    expect(sidebar).not.toContain("section?: ReactNode");
    expect(mobileNav).not.toContain("section?: ReactNode");
    expect(sidebar).not.toContain("سفارش‌های اخیر");
    expect(mobileNav).not.toContain("سفارش‌های اخیر");
    expect(layout).not.toContain("RecentOrdersSection");
    expect(layout).not.toContain("recent-orders");
  });

  it("کامپوننت قدیمی سایدبار حذف شده است", () => {
    let missing = false;
    try {
      read("src/components/layout/recent-orders.tsx");
    } catch {
      missing = true;
    }
    expect(missing).toBe(true);
  });
});

describe("صفحه ثبت سفارش و خلاصه ردیف — بازخورد کاربر", () => {
  const ordersPage = read("src/app/(app)/orders/page.tsx");
  const orderRow = read("src/app/(app)/orders/order-row.tsx");

  it("صفحه فقط صندوق فروش است؛ لیست و مدیریت سفارش‌ها به صفحه اختصاصی رفته", () => {
    expect(ordersPage).not.toContain("OrderRow");
    expect(ordersPage).toContain("today={tehranTodayKey()}");
    expect(ordersPage).toContain("get_top_selling_products");
    // کنترل‌های ویرایش/حذف سر جایشان در ردیف سفارش مانده‌اند
    expect(orderRow).toContain("deleteOrderAction");
    expect(orderRow).toContain("removeOrderItemAction");
    expect(orderRow).toContain("حذف قلم");
    expect(orderRow).toContain("حذف سفارش");
  });

  it("خلاصه ردیف: بدون شماره سفارش فنی و بدون نام ثبت‌کننده؛ تأیید حذف با تاریخ/ساعت", () => {
    expect(orderRow).not.toContain("orderNo");
    expect(orderRow).not.toContain("createdByName");
    expect(orderRow).not.toContain("ثبت:");
    // شناسه قابل‌فهم در پیام تأیید حذف سفارش
    expect(orderRow).toContain("placedLabel");
    expect(orderRow).toContain("placeLabel");
    expect(orderRow).toContain("کامل حذف شود");
  });
});
