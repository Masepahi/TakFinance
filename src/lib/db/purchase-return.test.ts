import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * قرارداد اصلاح/لغو برگشت از خرید (بازخورد تست Production):
 *  - Migration: تابع معکوس reverse_purchase_return (مدیر، موجودی، میانگین موزون، مبلغ فاکتور، Audit)
 *  - اکشن‌های اصلاح/حذف برگشت فقط برای مدیر با اعتبارسنجی کامل
 *  - نمایش «مبلغ خرید» در فرم برگشت و لیست برگشت‌های ثبت‌شده
 */
const read = (rel: string) => readFileSync(path.join(process.cwd(), rel), "utf8");
const migration = read("supabase/migrations/20261226090000_purchase_return_manage.sql").toLowerCase();

describe("مهاجرت ۲۰۲۶۱۲۲۶۰۹۰۰۰۰ — انصراف/اصلاح برگشت خرید", () => {
  const fn = migration.slice(migration.indexOf("create or replace function public.reverse_purchase_return"));

  it("فقط مدیر می‌تواند برگشت را معکوس کند و ورودی‌ها اعتبارسنجی می‌شوند", () => {
    expect(fn).toContain("if not public.is_admin() then");
    expect(fn).toContain("مقدار انصراف برگشت نامعتبر است");
    expect(fn).toContain("دلیل انصراف برگشت الزامی است");
    expect(fn).toContain("مقدار انصراف بیشتر از برگشت ثبت‌شده است");
    expect(fn).toContain("قلم خرید یافت نشد");
  });

  it("کالا به موجودی برمی‌گردد و میانگین موزون با فرمول معکوس اصلاح می‌شود", () => {
    expect(fn).toContain("perform public._add_stock(");
    // معکوس فرمول برگشت: value = old*avg + qty*price (نه منهای)
    expect(fn).toContain("v_old_qty * coalesce(v_ing.average_cost, 0) + p_quantity * coalesce(v_item.unit_price, 0)");
    expect(fn).toContain("greatest(v_value, 0) / v_new_qty");
    expect(fn).toContain("update public.ingredients set average_cost = v_new_avg");
  });

  it("مقدار برگشت کم و مبلغ فاکتور خرید برمی‌گردد (grand_total خودکار بازمحاسبه می‌شود)", () => {
    expect(fn).toContain("set returned_quantity = greatest(coalesce(returned_quantity, 0) - p_quantity, 0)");
    expect(fn).toContain("set total_amount = round(total_amount + round(p_quantity * coalesce(v_item.unit_price, 0), 2), 2)");
    // هیچ داده‌ای حذف نمی‌شود؛ فقط به‌روزرسانی
    expect(fn).not.toMatch(/delete\s+from/);
    expect(fn).not.toMatch(/drop\s+table/);
  });

  it("کل ماجرا در Audit ثبت و بهای تمام‌شده بازمحاسبه می‌شود", () => {
    expect(fn).toContain("'return_reverse'");
    expect(fn).toContain("insert into public.audit_logs");
    expect(fn).toContain("perform public._recalc_product_costs_internal(");
    expect(migration).toContain("revoke all on function public.reverse_purchase_return");
    expect(migration).toContain("grant execute on function public.reverse_purchase_return(uuid, numeric, text) to authenticated, service_role;");
    // تابع قبلی return_purchase_item حذف نشده
    expect(migration).not.toMatch(/drop function if exists public\.return_purchase_item/);
  });

  it("هیچ سیاست RLS جدیدی برای anon ساخته نمی‌شود", () => {
    expect(migration).not.toMatch(/create policy[^;]+to anon/);
    expect(migration).not.toMatch(/create policy[^;]+to public/);
  });
});

describe("اکشن‌های اصلاح/حذف برگشت در صفحه خرید", () => {
  const actions = read("src/app/(app)/purchases/actions.ts");
  const page = read("src/app/(app)/purchases/page.tsx");
  const rows = read("src/app/(app)/purchases/purchase-rows.tsx");

  it("هر دو اکشن فقط برای مدیر هستند و مقادیر را اعتبارسنجی می‌کنند", () => {
    expect(actions).toContain("updatePurchaseReturnAction");
    expect(actions).toContain("deletePurchaseReturnAction");
    for (const fnName of ["updatePurchaseReturnAction", "deletePurchaseReturnAction"]) {
      const start = actions.indexOf(`export async function ${fnName}`);
      const end = actions.indexOf("export async function", start + 10);
      const body = actions.slice(start, end === -1 ? undefined : end);
      expect(body, fnName).toContain("requireAdminAction()"); // گارد مشترک (جایگزین چک دستی نقش)
      expect(body, fnName).toContain("rpc(\"reverse_purchase_return\"");
    }
    // افزایش مقدار از مسیر موجود برگشت (return_purchase_item) استفاده می‌کند
    expect(actions).toContain('rpc("return_purchase_item"');
    // اعتبارسنجی سقف مقدار خرید
    expect(actions).toContain("نمی‌تواند بیشتر از مقدار خرید باشد");
    expect(actions).toContain("برگشتی برای این قلم ثبت نشده است");
  });

  it("صفحه خرید: لیست برگشت‌های ثبت‌شده با اصلاح و لغو + نمایش مبلغ خرید", () => {
    expect(page).toContain("برگشت‌های ثبت‌شده");
    expect(rows).toContain("updatePurchaseReturnAction");
    expect(rows).toContain("deletePurchaseReturnAction");
    expect(rows).toContain("مبلغ خرید قلم");
    expect(rows).toContain("مبلغ خرید:"); // در فرم برگشتِ قابل انجام
    expect(rows).toContain("لغو برگشت");
    expect(rows).toContain("ذخیره اصلاح برگشت");
    // پیام‌های موفقیت حالا ActionState اکشن‌ها هستند (toast) نه بنر صفحه
    expect(actions).toContain('"return-updated"');
    expect(actions).toContain('"return-deleted"');
    expect(actions).toContain("مقدار برگشت اصلاح شد");
    expect(actions).toContain("برگشت لغو شد");
  });
});
