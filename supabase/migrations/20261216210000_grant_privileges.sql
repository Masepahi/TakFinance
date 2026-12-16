-- ============================================================================
-- تاک‌یارد — اعطای دسترسی‌های جدولی (Privileges) برای نقش‌های Supabase
-- ----------------------------------------------------------------------------
-- در این پروژه هاست‌شده، جدول‌های ساخته‌شده در public به‌صورت خودکار به نقش‌های
-- anon / authenticated / service_role دسترسی نگرفتند (خطای permission denied).
-- این مهاجرت دسترسی‌ها را صریح و قابل‌بازبینی تعیین می‌کند:
--   service_role  : دسترسی کامل (بدون محدودیت ستونی؛ RLS هم دور زده می‌شود)
--   authenticated : طبق سیاست‌های RLS؛ ستون‌های حساس همچنان با GRANT ستونی
--                   از مهاجرت simplify_roles محدود مانده‌اند
--   anon          : فقط SELECT؛ چون هیچ سیاست RLS برای anon وجود ندارد،
--                   همیشه صفر ردیف برمی‌گرداند (نه نوشتن، نه خواندن داده)
-- ============================================================================

grant usage on schema public to anon, authenticated, service_role;

-- ---------- service_role: دسترسی کامل (کلاینت مدیر سمت سرور) ----------
grant select, insert, update, delete on all tables in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- ---------- توابع: فقط کاربران واردشده (نه anon / public) ----------
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated, service_role;

-- ---------- authenticated: دسترسی جدولی روی همه جدول‌ها ----------
-- RLS تعیین می‌کند admin چه کند و staff چه کند؛ هیچ کاربری خارج از سیاست‌ها ردیفی نمی‌بیند.
-- ستون‌های حساس (products.cost_cache/margin_cache، ingredients.average_cost،
-- suppliers تماس/آدرس، ingredient_pack_sizes.purchase_price، order_items.unit_cost)
-- در مهاجرت simplify_roles با REVOKE/GRANT ستونی از authenticated پنهان شده‌اند و
-- اینجا فقط مجوزهای نوشتن/حذف لازم اضافه می‌شود.
do $$
declare
  t record;
begin
  for t in
    select tablename
    from pg_tables
    where schemaname = 'public'
  loop
    execute format(
      'grant select, insert, update, delete on table public.%I to authenticated',
      t.tablename
    );
  end loop;
end;
$$;

-- بازاعمال محدودیت ستونی SELECT روی جدول‌های حساس (چون حلقه بالا SELECT جدولی
-- را دوباره اعطا کرد، این جدول‌ها باید دوباره محدود شوند).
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

-- ---------- anon: فقط خواندن؛ RLS هیچ سیاستی برای anon ندارد => صفر ردیف ----------
grant select on all tables in schema public to anon;
