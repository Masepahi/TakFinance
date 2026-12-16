import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * آزمون‌های قرارداد مهاجرت‌های بهای تمام‌شده و POS (بدون نیاز به دیتابیس زنده).
 * این تست‌ها قواعد حیاتی مالی/امنیتی را در متن SQL قفل می‌کنند تا در تغییرات
 * بعدی ناخواسته حذف یا تضعیف نشوند.
 */
const dir = path.join(process.cwd(), "supabase", "migrations");
const sql = readFileSync(path.join(dir, "20261217150000_cost_and_pos.sql"), "utf8").toLowerCase();
const idemSql = readFileSync(path.join(dir, "20261217170000_payment_request_idempotency.sql"), "utf8").toLowerCase();
const ownerSql = readFileSync(path.join(dir, "20261217180000_payment_request_owner_check.sql"), "utf8").toLowerCase();
const featuresSql = readFileSync(path.join(dir, "20261217090000_full_features.sql"), "utf8").toLowerCase();

describe("مهاجرت بهای تمام‌شده و POS — محاسبات مالی", () => {
  it("ستون cost_cache برای محصولات بدون قیمت معتبر قابل NULL شدن است", () => {
    expect(sql).toContain("alter table public.products alter column cost_cache drop not null");
    expect(sql).toContain("alter table public.products alter column cost_cache set default null");
  });

  it("محاسبه مجدد، محصول با رسپی بدون قیمت خرید معتبر را NULL می‌گذارد (بدون هزینه فرضی)", () => {
    const fn = sql.slice(sql.indexOf("create or replace function public._recalc_product_costs_internal"));
    expect(fn).toContain("v_cost := null;");
    expect(fn).toContain("i.average_cost is null or i.average_cost <= 0");
    expect(fn).toMatch(/if v_count > 0 and not v_unpriced then/);
    expect(fn).toMatch(/when v_cost is not null and r\.price > 0 then round/);
  });

  it("هر تغییر بهای تمام‌شده در audit_logs ثبت می‌شود", () => {
    const fn = sql.slice(sql.indexOf("create or replace function public._recalc_product_costs_internal"));
    expect(fn).toContain("insert into public.audit_logs");
    expect(fn).toContain("'cost_update'");
    expect(fn).toContain("'reason', p_reason");
  });

  it("برگشت از خرید فقط توسط مدیر و همراه با اصلاح میانگین موزون، موجودی و محاسبه مجدد است", () => {
    const fn = sql.slice(sql.indexOf("create or replace function public.return_purchase_item"));
    expect(fn).toContain("if not public.is_admin() then");
    expect(fn).toContain("perform public._consume_stock(");
    expect(fn).toContain("perform public._recalc_product_costs_internal(");
    expect(fn).toMatch(/greatest\(v_value, 0\) \/ v_new_qty/);
    expect(fn).toContain("returned_quantity = returned_quantity + p_quantity");
    expect(sql).toContain("add column if not exists returned_quantity numeric(14, 3) not null default 0");
  });

  it("موجودی هرگز منفی نمی‌شود: کسر موجودی پیش از کسر، موجودی کافی را بررسی می‌کند", () => {
    const consume = featuresSql.slice(featuresSql.indexOf("create or replace function public._consume_stock"));
    expect(consume).toContain("if v_available < p_quantity then");
    expect(consume).toContain("raise exception 'موجودی کافی نیست");
  });

  it("ثبت سفارش با p_client_token در برابر ثبت تکراری محافظت می‌کند", () => {
    const fn = sql.slice(sql.indexOf("create or replace function public.create_order"));
    expect(fn).toContain("p_client_token uuid default null");
    expect(fn).toContain("select id into v_existing from public.orders where client_token = p_client_token;");
    expect(fn).toContain("exception when unique_violation then");
    expect(fn).toContain("client_token");
  });

  it("snapshot قیمت و بهای تمام‌شده در اقلام سفارش حفظ می‌شود", () => {
    const fn = sql.slice(sql.indexOf("create or replace function public.create_order"));
    expect(fn).toContain("insert into public.order_items (order_id, product_id, product_name, quantity, unit_price, unit_cost, note)");
    expect(fn).toContain("coalesce(v_prod.cost_cache, 0)");
  });

  it("دسترسی staff به دسته‌بندی فعال و category_id محصولات محدود به RLS است", () => {
    expect(sql).toContain('create policy "staff_select_active_categories" on public.categories for select to authenticated');
    expect(sql).toContain("using (public.is_staff() and is_active)");
    expect(sql).toContain("grant select (category_id) on public.products to authenticated");
  });

  it("کلید idempotency سفارش و پرداخت ایندکس یکتا دارد (مهاجرت 150000 قبل از اصلاح 170000)", () => {
    expect(sql).toContain("create unique index if not exists idx_orders_client_token");
    expect(sql).toContain("create unique index if not exists idx_order_payments_client_token");
  });
});

describe("مهاجرت‌های idempotency پرداخت — سازگاری نهایی", () => {
  it("170000 ایندکس یکتای پرداخت را به غیریکتا تبدیل و جدول درخواست‌ها را می‌سازد", () => {
    expect(idemSql).toContain("drop index if exists public.idx_order_payments_client_token;");
    expect(idemSql).toContain("create table if not exists public.order_payment_requests");
    expect(idemSql).toMatch(/client_token uuid primary key/);
  });

  it("180000 در برخورد هم‌زمان مالکیت توکن را بررسی می‌کند و تابع نهایی همین فایل است", () => {
    const fn = ownerSql.slice(ownerSql.indexOf("create or replace function public.add_order_payment"));
    const branch = fn.slice(fn.indexOf("if v_claimed is null then"));
    expect(branch).toMatch(/select order_id into v_existing_order\s+from public\.order_payment_requests\s+where client_token = p_client_token;/);
    expect(branch).toContain("if v_existing_order <> p_order_id then");
    expect(branch).toContain("raise exception 'کلید درخواست پرداخت متعلق به سفارش دیگری است'");
    expect(branch).toContain("return;");
  });
});
