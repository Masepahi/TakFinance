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
    // تاریخ آینده ممنوع؛ امروز با ساعت واقعی ثبت می‌شود (گزارش ساعتی سالم بماند)
    expect(migration).toContain("raise exception 'تاریخ سفارش نمی‌تواند برای آینده باشد'");
    expect(migration).toContain("when p_placed_date is null then now()");
    expect(migration).toContain("when p_placed_date = (now() at time zone 'asia/tehran')::date then now()");
    expect(migration).toContain("else (p_placed_date::timestamp + time '12:00') at time zone 'asia/tehran'");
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
    // تاریخ آینده ممنوع + حفظ ساعت اصلی روی تاریخ جدید (گزارش ساعتی)
    expect(body).toContain("raise exception 'تاریخ سفارش نمی‌تواند برای آینده باشد'");
    expect(body).toContain("(v_order.placed_at at time zone 'asia/tehran')::time");
    expect(body).not.toContain("time '12:00'"); // دیگر ظهر نمی‌شود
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
    // جلوگیری از اعداد مالی ناسازگار: تخفیف بلاک می‌شود ولی مازاد پرداختی
    // به‌صورت خودکار از آخرین پرداخت‌ها کسر می‌شود (تا حذف قلم روی سفارش
    // پرداخت‌شده هم کار کند) و همه در Audit ثبت می‌شود
    expect(body).toContain("تخفیف فعلی از جمع جدید سفارش بیشتر است");
    expect(body).toContain("v_excess := v_paid - v_total");
    expect(body).toContain("order by created_at desc, id desc");
    expect(body).toContain("delete from public.order_payments where id = v_pay.id");
    expect(body).toContain("set amount = round(v_pay.amount - v_excess, 2)");
    expect(body).not.toContain("مبلغ پرداخت‌شده از مبلغ جدید سفارش بیشتر است");
    // Audit شامل مبلغ پرداختی قبل/بعد
    expect(body).toContain("'paid', v_paid_before");
    expect(body).toContain("'paid', v_paid");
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
  const orderRow = read("src/app/(app)/orders/order-row.tsx");
  const ordersPage = read("src/app/(app)/orders/page.tsx");

  it("اکشن‌های ویرایش/حذف فقط برای مدیر هستند و تاریخ ISO اعتبارسنجی می‌شود", () => {
    for (const fnName of ["updateOrderDateAction", "removeOrderItemAction", "deleteOrderAction"]) {
      const start = actions.indexOf(`export async function ${fnName}`);
      const end = actions.indexOf("export async function", start + 10);
      const body = actions.slice(start, end === -1 ? undefined : end);
      expect(body, fnName).toContain("requireAdminAction()"); // گارد مشترک (جایگزین چک دستی نقش)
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
    // لیبل نمایشی ندارد (خود فیلد تاریخ را نشان می‌دهد)؛ نام دسترس‌پذیری دارد
    expect(orderForm).toContain('ariaLabel="تاریخ سفارش"');
  });

  it("صفحه سفارش‌ها: تاریخ امروز را به فرم می‌دهد و ردیف‌ها امکانات ویرایش/حذف دارند", () => {
    expect(ordersPage).toContain("today={tehranTodayKey()}");
    // ردیف سفارش (کامپوننت کلاینت): تاریخ ویرایش = روز تهران + فرم‌های ویرایش/حذف
    expect(orderRow).toContain("tehranTodayKey(new Date(placedAt))"); // تاریخ ویرایش = روز تهران
    expect(orderRow).toContain("updateOrderDateAction");
    expect(orderRow).toContain("ذخیره تاریخ");
    expect(orderRow).toContain("removeOrderItemAction");
    expect(orderRow).toContain("حذف قلم");
    expect(orderRow).toContain("deleteOrderAction");
    expect(orderRow).toContain("حذف سفارش");
    // ویرایش تاریخ برای سفارش لغو‌شده نیست
    expect(orderRow).toContain('order.status !== "cancelled"');
    // پیام موفقیت حذف ActionState اکشن است (toast) نه بنر صفحه
    expect(actions).toContain("deleted:");
  });

  it("محافظ تاریخ آینده در سه لایه: کلاینت، سرور و پایگاه داده", () => {
    // کلاینت (فرم POS)
    expect(orderForm).toContain("placedDateKey > today");
    // سرور (ثبت سفارش + ویرایش تاریخ)
    expect(actions).toContain("placedDate > tehranTodayKey()");
    expect(actions).toContain("dateRaw > tehranTodayKey()");
    // پایگاه داده (دو تابع)
    expect(migration.split("create or replace function public.update_order_date").length - 1).toBe(1);
    const occurrences = migration.split("تاریخ سفارش نمی‌تواند برای آینده باشد").length - 1;
    expect(occurrences).toBe(2); // create_order + update_order_date
  });
});

describe("حذف سفارش — Foreign Key و Cascade (اسکیمای قبلی)", () => {
  const initial = read("supabase/migrations/20261216190000_initial_schema.sql").toLowerCase();
  const paymentMig = read("supabase/migrations/20261217170000_payment_request_idempotency.sql").toLowerCase();

  it("همه جدول‌های وابسته به orders با on delete cascade حذف می‌شوند", () => {
    const cascadeCount = (initial.match(/references public\.orders \(id\) on delete cascade/g) ?? []).length;
    expect(cascadeCount).toBe(3); // order_items, order_payments, order_status_history
    expect(paymentMig).toContain("order_id uuid not null references public.orders (id) on delete cascade");
    // افزودنی‌های سفارش از طریق order_items cascade حذف می‌شوند
    expect(initial).toContain("order_item_id uuid not null references public.order_items (id) on delete cascade");
  });

  it("audit_logs به orders FK ندارد؛ اسنپ‌شات بعد از حذف سفارش هم می‌ماند", () => {
    const start = initial.indexOf("create table public.audit_logs");
    const block = initial.slice(start, start + 600);
    expect(block).not.toContain("references public.orders");
    expect(block).toContain("entity_id uuid");
  });

  it("inventory_movements هیچ FK به orders ندارد (تاریخچه انبار بعد از حذف سفارش پابرجاست)", () => {
    const start = initial.indexOf("create table public.inventory_movements");
    const block = initial.slice(start, start + 900);
    expect(block).toContain("reference_id uuid");
    expect(block).not.toMatch(/reference_id uuid references/);
  });
});
