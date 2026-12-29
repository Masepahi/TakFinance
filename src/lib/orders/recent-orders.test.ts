import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * قرارداد انتقال «سفارش‌های اخیر» از صفحه /orders به سایدبار اصلی برنامه
 * (بازخورد کاربر) + حذف شماره سفارش فنی و نام ثبت‌کننده از خلاصه ردیف:
 *  - بخش سرور مشترک زیر منوی دسکتاپ و داخل کشوی موبایل
 *  - صفحه ثبت سفارش فقط صندوق فروش می‌شود
 *  - خلاصه ردیف: وضعیت/نوع/تاریخ/مبلغ — بدون order_no و بدون «ثبت: نام»
 */
const read = (rel: string) => readFileSync(path.join(process.cwd(), rel), "utf8");

describe("بخش «سفارش‌های اخیر» — کامپوننت سرور", () => {
  const recentOrders = read("src/components/layout/recent-orders.tsx");

  it("گارد نشست، دسترسی مدیر/کارمند و کوئری یکپارچه با سقف تعداد", () => {
    expect(recentOrders).toContain("getCurrentUser()");
    expect(recentOrders).toContain("if (!user) return null");
    expect(recentOrders).toContain('user.role === "admin" ? getAdminClient()');
    expect(recentOrders).toContain("RECENT_LIMIT = 40");
    expect(recentOrders).toContain(".limit(RECENT_LIMIT)");
    expect(recentOrders).toContain("order_items(id, order_id, product_name, quantity, unit_price, line_total, note)");
    expect(recentOrders).toContain("order_payments(order_id, method_id, amount)");
    expect(recentOrders).not.toContain('db.from("order_items").select("id, order_id');
  });

  it("همان المنت به دو منو پاس می‌شود پس بارگذاری داده یک‌باره است (cache)", () => {
    expect(recentOrders).toContain('import { cache } from "react"');
    expect(recentOrders).toContain("const loadRecentOrders = cache(");
  });

  it("شناسه فنی سفارش و نام ثبت‌کننده این بخش هم نمایش داده نمی‌شود", () => {
    expect(recentOrders).not.toContain("order_no");
    expect(recentOrders).not.toContain("created_by");
    expect(recentOrders).not.toContain("orderNo");
    expect(recentOrders).not.toContain("createdByName");
  });
});

describe("بخش «سفارش‌های اخیر» — جای‌گیری در پوسته", () => {
  const sidebar = read("src/components/layout/sidebar.tsx");
  const mobileNav = read("src/components/layout/mobile-nav.tsx");
  const layout = read("src/app/(app)/layout.tsx");

  it("سایدبار دسکتاپ: بخش بعد از nav (زیر منو) و فقط در حالت باز منو", () => {
    expect(sidebar).toContain("section?: ReactNode");
    expect(sidebar).toContain("{section && !collapsed ? (");
    const navClose = sidebar.indexOf("</nav>");
    const sectionRender = sidebar.indexOf("{section && !collapsed");
    expect(navClose).toBeGreaterThan(-1);
    expect(sectionRender).toBeGreaterThan(navClose);
  });

  it("کشوی موبایل: بخش بالای فوتر با اسکرول مستقل (سقف ارتفاع)", () => {
    expect(mobileNav).toContain("section?: ReactNode");
    expect(mobileNav).toContain("max-h-[40vh]");
    const sectionRender = mobileNav.indexOf("{section ? (");
    const footerRender = mobileNav.indexOf("{footer ? (");
    expect(sectionRender).toBeGreaterThan(-1);
    expect(footerRender).toBeGreaterThan(sectionRender);
  });

  it("layout هر دو منو را با همان بخش (داخل Suspense) تغذیه می‌کند", () => {
    expect(layout).toContain("RecentOrdersSection");
    expect(layout).toContain("<SidebarForViewer footer={footer} section={recentOrdersSection} />");
    expect(layout).toContain("<MobileNavForViewer footer={userFooter} section={recentOrdersSection} />");
  });
});

describe("صفحه ثبت سفارش و خلاصه ردیف — بازخورد کاربر", () => {
  const ordersPage = read("src/app/(app)/orders/page.tsx");
  const orderRow = read("src/app/(app)/orders/order-row.tsx");

  it("صفحه فقط صندوق فروش است؛ لیست و مدیریت سفارش‌ها به سایدبار رفته", () => {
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
