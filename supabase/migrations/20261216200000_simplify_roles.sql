-- ============================================================================
-- تاک‌یارد — ساده‌سازی مدل دسترسی به دو نقش (admin / staff)
-- ----------------------------------------------------------------------------
-- این مهاجرت بدون نیاز به اعمال مجدد مهاجرت اولیه روی پروژه هاست‌شده اجرا می‌شود:
--   ۱. همه سیاست‌های قدیمی حذف و سیاست‌های تازه ساخته می‌شوند
--   ۲. نقش‌های manager / cashier / barista / waiter حذف و به staff تبدیل می‌شوند
--   ۳. دسترسی staff فقط به ثبت سفارش و خرید (و خواندن حداقلی کاتالوگ) محدود می‌شود
--   ۴. دسترسی admin روی همه جدول‌ها کامل و بدون محدودیت است
--   ۵. ستون‌های پرداخت خرید (روش پرداخت، مبلغ، توضیح، زمان) اضافه می‌شوند
-- ============================================================================

-- ============================================================================
-- ۱) حذف همه سیاست‌های قبلی
-- ============================================================================

do $$
declare
  p record;
begin
  for p in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
  loop
    execute format(
      'drop policy if exists %I on %I.%I',
      p.policyname, p.schemaname, p.tablename
    );
  end loop;
end;
$$;

-- ============================================================================
-- ۲) ساده‌سازی نقش‌ها به دو نقش admin / staff
-- ============================================================================

alter table public.profiles drop constraint if exists profiles_role_check;

-- هر نقش غیرمدیر (manager / cashier / barista / waiter / ...) به staff تبدیل می‌شود
update public.profiles
set role = 'staff'
where role <> 'admin';

alter table public.profiles alter column role set default 'staff';

alter table public.profiles
  add constraint profiles_role_check check (role in ('admin', 'staff'));

-- ============================================================================
-- ۳) توابع کمکی نقش (نسخه دو نقشی)
-- ============================================================================

-- توابع قدیمی دیگر استفاده نمی‌شوند و باید حذف شوند
drop function if exists public.is_manager_or_admin();
drop function if exists public.is_active_staff();

create or replace function public.current_app_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select p.role from public.profiles p where p.id = auth.uid() and p.is_active),
    'none'
  );
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.current_app_role() = 'admin';
$$;

create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.current_app_role() = 'staff';
$$;

-- ============================================================================
-- ۴) جزئیات پرداخت خرید (برای ثبت خرید توسط staff)
-- ============================================================================

alter table public.purchases
  add column if not exists payment_method_id uuid
    references public.payment_methods (id) on delete set null,
  add column if not exists paid_amount numeric(14, 2) not null default 0
    check (paid_amount >= 0),
  add column if not exists payment_note text,
  add column if not exists paid_at timestamptz;

create index if not exists idx_purchases_created_by
  on public.purchases (created_by, created_at desc);

-- ============================================================================
-- ۴.۱ حذف نام‌های مربوط به نقش‌های قدیمی از جدول سفارش‌ها
-- ----------------------------------------------------------------------------
-- ستون «ثبت‌کننده سفارش» از cashier_id به created_by تغییر نام می‌دهد و ستون
-- waiter_id (مربوط به نقش حذف‌شده گارسون) حذف می‌شود. سیاست‌های RLS جدید
-- (بخش ۶) با نام created_by نوشته شده‌اند.
-- ============================================================================

alter table public.orders rename column cashier_id to created_by;

drop index if exists public.idx_orders_waiter;
alter table public.orders drop column if exists waiter_id;

-- ============================================================================
-- ۵) محدودسازی ستون‌های حساس برای نقش دیتابیس authenticated
-- ----------------------------------------------------------------------------
-- همه کاربران واردشده (اعم از admin و staff) در Supabase نقش دیتابیس
-- «authenticated» را دارند؛ پس ستون‌های حساس با GRANT ستونی پنهان می‌شوند.
-- admin برای خواندن کامل این جدول‌ها از کلاینت service_role (فقط سرور) استفاده
-- می‌کند که محدودیت ستونی ندارد. staff فقط حداقلِ لازم برای ثبت سفارش و خرید را
-- می‌بیند: نام/قیمت محصول، نام و واحد ماده، نام تأمین‌کننده و اقلام سفارش
-- (بدون unit_cost و بهای تمام‌شده).
-- ============================================================================

revoke select on public.products from authenticated;
grant select (id, name, price, is_active) on public.products to authenticated;

revoke select on public.ingredients from authenticated;
grant select (id, name, unit, is_active) on public.ingredients to authenticated;

revoke select on public.suppliers from authenticated;
grant select (id, name, is_active) on public.suppliers to authenticated;

revoke select on public.ingredient_pack_sizes from authenticated;
grant select (id, ingredient_id, label, base_quantity) on public.ingredient_pack_sizes to authenticated;

revoke select on public.order_items from authenticated;
grant select (id, order_id, product_id, product_name, quantity, unit_price, line_total, note, snapshot_at)
  on public.order_items to authenticated;

revoke insert on public.order_items from authenticated;
grant insert (order_id, product_id, product_name, quantity, unit_price, note)
  on public.order_items to authenticated;

revoke update on public.order_items from authenticated;
grant update (product_id, product_name, quantity, unit_price, note)
  on public.order_items to authenticated;

-- ============================================================================
-- ۶) سیاست‌های RLS جدید
-- ============================================================================

-- ----------------------------------------------------------------------------
-- ۶.۱ دسترسی کامل admin روی تک‌تک جدول‌ها (unrestricted)
-- ----------------------------------------------------------------------------

create policy "admin_all" on public.profiles for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "admin_all" on public.settings for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "admin_all" on public.payment_methods for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "admin_all" on public.categories for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "admin_all" on public.products for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "admin_all" on public.product_price_history for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "admin_all" on public.suppliers for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "admin_all" on public.ingredients for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "admin_all" on public.ingredient_pack_sizes for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "admin_all" on public.recipes for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "admin_all" on public.recipe_items for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "admin_all" on public.customization_groups for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "admin_all" on public.customization_options for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "admin_all" on public.inventory_items for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "admin_all" on public.inventory_movements for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "admin_all" on public.purchases for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "admin_all" on public.purchase_items for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "admin_all" on public.orders for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "admin_all" on public.order_items for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "admin_all" on public.order_item_modifiers for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "admin_all" on public.order_payments for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "admin_all" on public.order_status_history for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "admin_all" on public.waste_records for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "admin_all" on public.expense_categories for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "admin_all" on public.expenses for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "admin_all" on public.backups for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "admin_all" on public.audit_logs for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ----------------------------------------------------------------------------
-- ۶.۲ دسترسی حداقلی staff
-- staff فقط: ثبت سفارش (و اقلام/پرداخت آن)، ثبت خرید (و اقلام/پرداخت آن)،
-- و خواندن حداقلی محصول/تأمین‌کننده/ماده/واحد/روش پرداخت.
-- staff هیچ سیاستی روی settings، دسته‌ها، دستور پخت، انبار، ضایعات، هزینه‌ها،
-- پشتیبان‌گیری، تاریخچه ممیزی، تاریخچه قیمت و گزارش‌ها ندارد.
-- ----------------------------------------------------------------------------

-- پروفایل خودش (برای نمایش نام در رابط کاربری)
create policy "staff_select_own_profile" on public.profiles for select to authenticated
  using (public.is_staff() and id = auth.uid());

-- روش‌های پرداخت فعال (برای ثبت پرداخت سفارش و خرید)
create policy "staff_select_payment_methods" on public.payment_methods for select to authenticated
  using (public.is_staff() and is_active);

-- حداقل اطلاعات محصولات فعال
create policy "staff_select_products" on public.products for select to authenticated
  using (public.is_staff() and is_active);

-- حداقل اطلاعات مواد اولیه فعال (واحد پایه)
create policy "staff_select_ingredients" on public.ingredients for select to authenticated
  using (public.is_staff() and is_active);

-- حداقل اطلاعات تأمین‌کنندگان فعال
create policy "staff_select_suppliers" on public.suppliers for select to authenticated
  using (public.is_staff() and is_active);

-- اندازه بسته‌های مواد فعال (برای انتخاب واحد در خرید)
create policy "staff_select_ingredient_pack_sizes" on public.ingredient_pack_sizes for select to authenticated
  using (
    public.is_staff()
    and exists (
      select 1 from public.ingredients i
      where i.id = ingredient_id and i.is_active
    )
  );

-- گزینه‌های سفارشی‌سازی محصولات فعال (برای ثبت اقلام سفارش)
create policy "staff_select_customization_groups" on public.customization_groups for select to authenticated
  using (
    public.is_staff()
    and exists (
      select 1 from public.products p
      where p.id = product_id and p.is_active
    )
  );

create policy "staff_select_customization_options" on public.customization_options for select to authenticated
  using (
    public.is_staff()
    and is_active
    and exists (
      select 1 from public.customization_groups g
      where g.id = group_id
    )
  );

-- ---------- سفارش‌ها: staff فقط سفارش‌های خودش را می‌بیند/می‌سازد ----------
create policy "staff_select_own_orders" on public.orders for select to authenticated
  using (public.is_staff() and created_by = auth.uid());

create policy "staff_insert_own_orders" on public.orders for insert to authenticated
  with check (
    public.is_staff()
    and created_by = auth.uid()
    and status = 'open'
  );

-- ویرایش فقط روی سفارش بازِ خودش؛ بعد از پرداخت (paid) دیگر قابل تغییر نیست
create policy "staff_update_own_open_orders" on public.orders for update to authenticated
  using (
    public.is_staff()
    and created_by = auth.uid()
    and status = 'open'
  )
  with check (
    public.is_staff()
    and created_by = auth.uid()
    and status in ('open', 'paid')
  );

-- ---------- اقلام سفارش ----------
create policy "staff_select_own_order_items" on public.order_items for select to authenticated
  using (
    public.is_staff()
    and exists (
      select 1 from public.orders o
      where o.id = order_id and o.created_by = auth.uid()
    )
  );

create policy "staff_insert_own_open_order_items" on public.order_items for insert to authenticated
  with check (
    public.is_staff()
    and exists (
      select 1 from public.orders o
      where o.id = order_id and o.created_by = auth.uid() and o.status = 'open'
    )
  );

create policy "staff_update_own_open_order_items" on public.order_items for update to authenticated
  using (
    public.is_staff()
    and exists (
      select 1 from public.orders o
      where o.id = order_id and o.created_by = auth.uid() and o.status = 'open'
    )
  )
  with check (
    public.is_staff()
    and exists (
      select 1 from public.orders o
      where o.id = order_id and o.created_by = auth.uid() and o.status = 'open'
    )
  );

create policy "staff_delete_own_open_order_items" on public.order_items for delete to authenticated
  using (
    public.is_staff()
    and exists (
      select 1 from public.orders o
      where o.id = order_id and o.created_by = auth.uid() and o.status = 'open'
    )
  );

-- ---------- افزودنی‌های اقلام سفارش ----------
create policy "staff_select_own_order_item_modifiers" on public.order_item_modifiers for select to authenticated
  using (
    public.is_staff()
    and exists (
      select 1 from public.order_items oi
      join public.orders o on o.id = oi.order_id
      where oi.id = order_item_id and o.created_by = auth.uid()
    )
  );

create policy "staff_insert_own_open_order_item_modifiers" on public.order_item_modifiers for insert to authenticated
  with check (
    public.is_staff()
    and exists (
      select 1 from public.order_items oi
      join public.orders o on o.id = oi.order_id
      where oi.id = order_item_id and o.created_by = auth.uid() and o.status = 'open'
    )
  );

create policy "staff_update_own_open_order_item_modifiers" on public.order_item_modifiers for update to authenticated
  using (
    public.is_staff()
    and exists (
      select 1 from public.order_items oi
      join public.orders o on o.id = oi.order_id
      where oi.id = order_item_id and o.created_by = auth.uid() and o.status = 'open'
    )
  )
  with check (
    public.is_staff()
    and exists (
      select 1 from public.order_items oi
      join public.orders o on o.id = oi.order_id
      where oi.id = order_item_id and o.created_by = auth.uid() and o.status = 'open'
    )
  );

create policy "staff_delete_own_open_order_item_modifiers" on public.order_item_modifiers for delete to authenticated
  using (
    public.is_staff()
    and exists (
      select 1 from public.order_items oi
      join public.orders o on o.id = oi.order_id
      where oi.id = order_item_id and o.created_by = auth.uid() and o.status = 'open'
    )
  );

-- ---------- پرداخت‌های سفارش: فقط افزودن روی سفارش باز خودش ----------
create policy "staff_select_own_order_payments" on public.order_payments for select to authenticated
  using (
    public.is_staff()
    and exists (
      select 1 from public.orders o
      where o.id = order_id and o.created_by = auth.uid()
    )
  );

create policy "staff_insert_own_open_order_payments" on public.order_payments for insert to authenticated
  with check (
    public.is_staff()
    and exists (
      select 1 from public.orders o
      where o.id = order_id and o.created_by = auth.uid() and o.status = 'open'
    )
  );

-- ---------- تاریخچه وضعیت سفارش ----------
create policy "staff_select_own_order_status_history" on public.order_status_history for select to authenticated
  using (
    public.is_staff()
    and exists (
      select 1 from public.orders o
      where o.id = order_id and o.created_by = auth.uid()
    )
  );

create policy "staff_insert_own_open_order_status_history" on public.order_status_history for insert to authenticated
  with check (
    public.is_staff()
    and exists (
      select 1 from public.orders o
      where o.id = order_id and o.created_by = auth.uid() and o.status = 'open'
    )
  );

-- ---------- خریدها: staff فقط خریدهای خودش را ثبت/مشاهده می‌کند ----------
-- خرید ثبت‌شده قطعی است؛ staff هیچ سیاست update/delete روی خریدها ندارد.
create policy "staff_select_own_purchases" on public.purchases for select to authenticated
  using (public.is_staff() and created_by = auth.uid());

create policy "staff_insert_own_purchases" on public.purchases for insert to authenticated
  with check (public.is_staff() and created_by = auth.uid());

-- ---------- اقلام خرید ----------
create policy "staff_select_own_purchase_items" on public.purchase_items for select to authenticated
  using (
    public.is_staff()
    and exists (
      select 1 from public.purchases p
      where p.id = purchase_id and p.created_by = auth.uid()
    )
  );

create policy "staff_insert_own_purchase_items" on public.purchase_items for insert to authenticated
  with check (
    public.is_staff()
    and exists (
      select 1 from public.purchases p
      where p.id = purchase_id and p.created_by = auth.uid()
    )
  );
