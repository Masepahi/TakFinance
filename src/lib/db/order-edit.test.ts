import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * قرارداد تاریخ سفارش و ویرایش/حذف سفارش ثبت‌شده (بازخورد تست Production):
 *  - create_order با پارامتر تاریخ (پیش‌فرض = اکنون، بدون دست زدن به رفتار قبلی)
 *  - ویرایش تاریخ، حذف یک قلم و حذف کامل سفارش فقط برای مدیر
 *  - برگرداندن موجودی + جلوگیری از اعداد مالی ناسازگار + Audit کامل
 */
const read = (rel: string) => readFileSync(path.join(process.cwd(), rel), "utf8");
const migration = read("supabase/migrations/20261228150000_order_edit.sql").toLowerCase();

describe("مهاجرت ۲۰۲۶۱۲۲۸۱۵۰۰۰۰ — تاریخ و ویرایش سفارش", () => {
  it("create_order با پارامتر تاریخ جایگزین نسخه قبلی می‌شود (بدون ایجاد overload)", () => {
    expect(migration).toContain("drop function if exists public.create_order(text, text, text, numeric, text, jsonb, jsonb, uuid, uuid);");
    expect(migration).toContain("p_placed_date date default null");
    expect(migration).toContain("grant execute on function public.create_order(text, text, text, numeric, text, jsonb, jsonb, uuid, uuid, date) to authenticated, service_role;");
    // تاریخ بدون ورودی = اکنون (رفتار قبلی حفظ شده)
    expect(migration).toContain("when p_placed_date is not null then (p_placed_date::timestamp + time '12:00') at time zone 'asia/tehran'");
    expect(migration).toContain("else now()");
    expect(migration).toContain("v_placed_at, p_client_token");
    // پرداخت سفارش ثبت‌شده با همان تاریخ بسته می‌شود
    expect(migration).toContain("then v_placed_at else null end");
    // قراردادهای قبلی (idempotency، تخفیف، ثبت‌کننده) دست‌نخورده
    expect(migration).toContain("exception when unique_violation then");
    expect(migration).toContain("مبلغ تخفیف بیشتر از جمع سفارش است");
    expect(migration).toContain("then p_created_by else auth.uid() end");
  });

  it("ویرایش تاریخ: فقط مدیر، بدون تغییر سفارش لغو‌شده، با Audit", () => {
    const fn = migration.slice(migration.indexOf("create or replace function public.update_order_date"));
    const end = fn.indexOf("revoke all");
    const body = fn.slice(0, end === -1 ? undefined : end);
    expect(body).toContain("if not public.is_admin() then");
    expect(body).toContain("تاریخ سفارش نامعتبر است");
    expect(body).toContain("سفارش لغو‌شده قابل ویرایش نیست");
    expect(body).toContain("set placed_at = v_new");
    expect(body).toContain("'update', 'order'");
    expect(body).toContain("ویرایش تاریخ سفارش");
  });

  it("حذف قلم: برگرداندن موجودی + بازمحاسبه جمع + نگه داشتن اعداد مالی", () => {
    const fn = migration.slice(migration.indexOf("create or replace function public.remove_order_item"));
    const end = fn.indexOf("revoke all");
    const body = fn.slice(0, end === -1 ? undefined : end);
    expect(body).toContain("if not public.is_admin() then");
    expect(body).toContain("دلیل حذف قلم الزامی است");
    expect(body).toContain("سفارش لغو‌شده قابل ویرایش نیست");
    expect(body).toContain("حداقل یک قلم داشته باشد");
    // برگشت موجودی همان قلم (حلقه دستور پخت مثل لغو سفارش)
    expect(body).toContain("perform public._add_stock(");
    expect(body).toContain("'return', 'order', p_order_id");
    expect(body).toContain("حذف قلم «");
    // بازمحاسبه جمع و وضعیت
    expect(body).toContain("select round(coalesce(sum(line_total), 0), 2) into v_subtotal");
    expect(body).toContain("set subtotal = v_subtotal");
    expect(body).toContain("v_new_status := case when v_paid >= v_total - 0.001 then 'paid' else 'open' end");
    // جلوگیری از اعداد مالی ناسازگار
    expect(body).toContain("تخفیف فعلی از جمع جدید سفارش بیشتر است");
    expect(body).toContain("مبلغ پرداخت‌شده از مبلغ جدید سفارش بیشتر است");
    // Audit و تاریخچه وضعیت
    expect(body).toContain("'update', 'order'");
    expect(body).toContain("insert into public.order_status_history");
    expect(body).not.toMatch(/drop\s+table/);
  });

  it("حذف کامل سفارش: اسنپ‌شات کامل در Audit، برگشت موجودی (مگر لغو‌شده) و cascade", () => {
    const fn = migration.slice(migration.indexOf("create or replace function public.delete_order"));
    expect(fn).toContain("if not public.is_admin() then");
    expect(fn).toContain("دلیل حذف سفارش الزامی است");
    // اسنپ‌شات شامل اقلام و پرداخت‌ها
    expect(fn).toContain("'items'");
    expect(fn).toContain("'payments'");
    expect(fn).toContain("'delete', 'order'");
    // فقط برای سفارش غیرلغوشده موجودی برمی‌گردد (لغو قبلاً برگردانده)
    expect(fn).toContain("if v_order.status <> 'cancelled' then");
    expect(fn).toContain("perform public._add_stock(");
    expect(fn).toContain("حذف سفارش ");
    // حذف خود سفارش؛ بقیه با cascade
    expect(fn).toContain("delete from public.orders where id = p_order_id");
    expect(fn).toContain("revoke all on function public.delete_order(uuid, text) from public, anon;");
    expect(fn).toContain("grant execute on function public.delete_order(uuid, text) to authenticated, service_role;");
    expect(migration).not.toMatch(/drop\s+table/);
    expect(migration).not.toMatch(/truncate/);
  });

  it("هیچ سیاست RLS جدیدی برای anon ساخته نمی‌شود", () => {
    expect(migration).not.toMatch(/create policy[^;]+to anon/);
    expect(migration).not.toMatch(/create policy[^;]+to public/);
  });
});

describe("کدهای سمت کلاینت/سرور — تاریخ و ویرایش سفارش", () => {
  const actions = read("src/app/(app)/orders/actions.ts");
  const orderForm = read("src/app/(app)/orders/order-form.tsx");
  const ordersPage = read("src/app/(app)/orders/page.tsx");

  it("اکشن‌های ویرایش/حذف فقط برای مدیر هستند و تاریخ ISO اعتبارسنجی می‌شود", () => {
    for (const fnName of ["updateOrderDateAction", "removeOrderItemAction", "deleteOrderAction"]) {
      const start = actions.indexOf(`export async function ${fnName}`);
      const end = actions.indexOf("export async function", start + 10);
      const body = actions.slice(start, end === -1 ? undefined : end);
      expect(body, fnName).toContain('user.role !== "admin"');
      expect(body, fnName).toContain("revalidateOrderPaths()");
    }
    expect(actions).toContain('fail("تاریخ سفارش معتبر نیست');
    expect(actions).toContain("/^\\d{4}-\\d{2}-\\d{2}$/.test(dateRaw)");
    expect(actions).toContain('rpc("update_order_date"');
    expect(actions).toContain('rpc("remove_order_item"');
    expect(actions).toContain('rpc("delete_order"');
    // زنجیره fallback برای دیتابیس بدون مهاجرت جدید
    expect(actions).toContain("isMissingFn");
    expect(actions).toContain("p_placed_date: placedDate");
  });

  it("فرم POS فیلد تاریخ شمسی با پیش‌فرض امروز دارد و به سرور می‌فرستد", () => {
    expect(orderForm).toContain("JalaliDateInput");
    expect(orderForm).toContain('name="placedDate"');
    expect(orderForm).toContain("placedDate: placedDateKey");
    expect(orderForm).toContain("useState(today)");
    expect(orderForm).toContain("setPlacedDateKey(today)"); // ریست بعد از ثبت موفق
    expect(orderForm).toContain('label="تاریخ سفارش"');
  });

  it("صفحه سفارش‌ها: تاریخ امروز را به فرم می‌دهد و امکانات ویرایش/حذف دارد", () => {
    expect(ordersPage).toContain("today={tehranTodayKey()}");
    expect(ordersPage).toContain("tehranTodayKey(new Date(o.placed_at))"); // تاریخ ویرایش = روز تهران
    expect(ordersPage).toContain("updateOrderDateAction");
    expect(ordersPage).toContain("ذخیره تاریخ");
    expect(ordersPage).toContain("removeOrderItemAction");
    expect(ordersPage).toContain("حذف قلم");
    expect(ordersPage).toContain("deleteOrderAction");
    expect(ordersPage).toContain("حذف سفارش");
    expect(ordersPage).toContain("deleted:"); // پیام وضعیت حذف
    // ویرایش تاریخ برای سفارش لغو‌شده نیست
    expect(ordersPage).toContain('o.status !== "cancelled"');
  });
});
