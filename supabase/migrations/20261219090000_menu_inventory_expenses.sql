-- ============================================================================
-- تاک‌یارد — بهبود منو، انبار، هزینه‌ها و گزارش مالی (افزایشی و غیرمخرب)
--   * ستون عنوان برای هزینه‌ها (بدون دست زدن به رکوردهای قبلی)
--   * دسته‌بندی‌های جدید هزینه (مواد اولیه، هزینه جاری، تبلیغات، لوازم) + اصلاح kind
--   * تاریخ واقعی اصلاح موجودی (occurred_at) با حفظ تاریخچه قبلی
--   * تابع اصلاح موجودی با تاریخ شمسی + تابع سریع ساخت ماده اولیه (خرید)
--   * ایندکس‌های کوئری‌های پرکاربرد (گزارش‌ها، انبار، هزینه‌ها)
-- هیچ جدول/رکوردی حذف یا بازنویسی نمی‌شود.
-- ============================================================================

-- ---------- ۱) عنوان برای هزینه‌ها (جست‌وجو و نمایش؛ رکوردهای قدیمی دست‌نخورده) ----------
alter table public.expenses
  add column if not exists title text;

-- ---------- ۲) دسته‌بندی‌های هزینه: ثابت = اجاره/حقوق، بقیه متغیر ----------
insert into public.expense_categories (name, code, kind) values
  ('مواد اولیه', 'materials', 'variable'),
  ('هزینه جاری', 'operating', 'variable'),
  ('تبلیغات', 'ads', 'variable'),
  ('لوازم مصرفی', 'supplies', 'variable'),
  ('لوازم سرمایه‌ای', 'capital', 'variable')
on conflict (code) do nothing;

update public.expense_categories set kind = 'fixed'
  where code in ('rent', 'salary');

update public.expense_categories set kind = 'variable'
  where code in ('utilities', 'internet', 'repair', 'other');

-- نمایش دسته تعمیرات با عنوان کامل‌تر؛ کد/شناسه و رکوردهای تاریخی تغییری نمی‌کنند
update public.expense_categories set name = 'تعمیرات و نگهداری'
  where code = 'repair' and name = 'تعمیرات';

-- ---------- ۳) تاریخ واقعی حرکت انبار (بدون خراب کردن تاریخچه) ----------
alter table public.inventory_movements
  add column if not exists occurred_at timestamptz;

-- ردیف‌های قدیمی: همان زمان ثبت اولیه
update public.inventory_movements
set occurred_at = created_at
where occurred_at is null;

alter table public.inventory_movements
  alter column occurred_at set default now();

alter table public.inventory_movements
  alter column occurred_at set not null;

create index if not exists idx_inventory_movements_occurred
  on public.inventory_movements (occurred_at desc);

-- ---------- ۴) اصلاح موجودی با تاریخ (نسخه جدید؛ نسخه قبلی حفظ می‌شود) ----------
-- تفاوت با adjust_inventory: تاریخ اصلاح (شمسی/میلادی به صورت کلید میلادی) پذیرفته
-- می‌شود و در occurred_at حرکت ثبت می‌شود. اعتبارسنجی موجودی منفی با همان
-- _consume_stock (خطا در صورت کمبود موجودی) انجام می‌شود.
create or replace function public.adjust_inventory_dated(
  p_ingredient_id uuid,
  p_delta numeric,
  p_reason text,
  p_adjusted_date date default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ing record;
  v_date date;
begin
  if not public.is_admin() then
    raise exception 'forbidden';
  end if;
  if coalesce(p_delta, 0) = 0 then
    raise exception 'مقدار اصلاح نمی‌تواند صفر باشد';
  end if;
  if coalesce(trim(p_reason), '') = '' then
    raise exception 'دلیل اصلاح موجودی الزامی است';
  end if;

  select id, name, average_cost into v_ing
  from public.ingredients where id = p_ingredient_id;
  if not found then
    raise exception 'ماده اولیه یافت نشد';
  end if;

  v_date := coalesce(p_adjusted_date, (now() at time zone 'Asia/Tehran')::date);

  if p_delta > 0 then
    perform public._add_stock(
      p_ingredient_id, p_delta, coalesce(v_ing.average_cost, 0), 'adjustment', 'manual', null,
      trim(p_reason), 'opened', 1, null, null
    );
  else
    perform public._consume_stock(
      p_ingredient_id, -p_delta, 'adjustment', 'manual', null, trim(p_reason)
    );
  end if;

  -- تاریخ اصلاح انتخابی روی همان حرکتی که همین تراکنش ساخته ثبت می‌شود
  update public.inventory_movements
  set occurred_at = (v_date::timestamp + time '12:00') at time zone 'Asia/Tehran'
  where id = (
    select id from public.inventory_movements
    where ingredient_id = p_ingredient_id
      and movement_type = 'adjustment'
      and reference_type = 'manual'
      and performed_by = auth.uid()
      and reason = trim(p_reason)
    order by created_at desc, id desc
    limit 1
  );

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, after)
  values (
    auth.uid(), 'adjust', 'inventory', p_ingredient_id,
    jsonb_build_object('ingredient', v_ing.name, 'delta', p_delta, 'reason', p_reason, 'date', v_date)
  );
end;
$$;

revoke all on function public.adjust_inventory_dated(uuid, numeric, text, date) from public, anon;
grant execute on function public.adjust_inventory_dated(uuid, numeric, text, date) to authenticated, service_role;

-- ---------- ۵) سریع ساخت ماده اولیه هنگام خرید (مدیر و کارمند) ----------
-- جلوگیری از قلم تکراری با نام یکسان (بدون در نظر گرفتن حروف بزرگ/کوچک و فاصله)
create or replace function public.quick_create_ingredient(
  p_name text,
  p_category text default null,
  p_unit text default 'g',
  p_low_stock_threshold numeric default 0
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
  v_id uuid;
begin
  if not (public.is_admin() or public.is_staff()) then
    raise exception 'forbidden';
  end if;

  v_name := btrim(coalesce(p_name, ''));
  if length(v_name) < 2 then
    raise exception 'نام ماده اولیه کوتاه است';
  end if;
  if p_unit not in ('g', 'ml', 'unit') then
    raise exception 'واحد پایه نامعتبر است';
  end if;
  if coalesce(p_low_stock_threshold, 0) < 0 then
    raise exception 'حد هشدار موجودی نامعتبر است';
  end if;
  if exists (
    select 1 from public.ingredients i
    where lower(btrim(i.name)) = lower(v_name)
  ) then
    raise exception 'ماده اولیه تکراری است';
  end if;

  insert into public.ingredients (name, unit, low_stock_threshold, category)
  values (
    v_name,
    p_unit,
    greatest(coalesce(p_low_stock_threshold, 0), 0),
    coalesce(nullif(btrim(coalesce(p_category, '')), ''), 'عمومی')
  )
  returning id into v_id;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, after)
  values (
    auth.uid(), 'create', 'ingredient', v_id,
    jsonb_build_object('name', v_name, 'unit', p_unit, 'category', p_category, 'threshold', p_low_stock_threshold)
  );

  return v_id;
end;
$$;

revoke all on function public.quick_create_ingredient(text, text, text, numeric) from public, anon;
grant execute on function public.quick_create_ingredient(text, text, text, numeric) to authenticated, service_role;

-- ---------- ۶) ایندکس‌های کوئری‌های پرکاربرد ----------
-- گزارش‌ها: سفارش‌های پرداخت‌شده در بازه تاریخ
create index if not exists idx_orders_status_placed
  on public.orders (status, placed_at desc);

-- گزارش مصرف/ضایعات: حرکت‌های نوع خاص در بازه
create index if not exists idx_inventory_movements_type_created
  on public.inventory_movements (movement_type, created_at desc);

-- هزینه‌ها: فیلتر دسته و بازه تاریخ
create index if not exists idx_expenses_category
  on public.expenses (category_id);

create index if not exists idx_expenses_date_category
  on public.expenses (incurred_date desc, category_id);

-- برگشت از خرید و بازمحاسبه: جست‌وجوی اقلام یک ماده
create index if not exists idx_purchase_items_ingredient
  on public.purchase_items (ingredient_id);

-- POS: فهرست محصولات فعال مرتب‌شده
create index if not exists idx_products_active_name
  on public.products (is_active, name)
  where deleted_at is null;
