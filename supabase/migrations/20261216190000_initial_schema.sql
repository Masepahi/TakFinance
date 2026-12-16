-- ============================================================================
-- تاک‌یارد — مهاجرت اولیه (M1)
-- اسکیمای کامل پایگاه داده، توابع کمکی، تریگرها، RLS و داده‌های مرجع
-- ----------------------------------------------------------------------------
-- این مهاجرت طبق DATABASE_SCHEMA.md ساخته شده است. همه جدول‌ها RLS دارند و
-- هیچ جدولی بدون سیاست، دسترسی عمومی ندارد.
-- ============================================================================

-- ============================================================================
-- ۰) توابع کمکی
-- ============================================================================

-- به‌روزرسانی خودکار ستون updated_at
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- نکته: توابع وابسته به جدول profiles (نقش کاربر) بعد از ساخت جدول در
-- بخش «توابع کمکی نقش» تعریف می‌شوند، چون PostgreSQL بدنه توابع SQL را
-- هنگام ساخت بررسی می‌کند و جدول باید از قبل وجود داشته باشد.

-- ============================================================================
-- ۱) جدول‌ها
-- ============================================================================

-- ---------- افراد و تنظیمات ----------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  role text not null default 'cashier'
    check (role in ('admin', 'manager', 'cashier', 'barista')),
  phone text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- توابع کمکی نقش (بعد از ساخت جدول profiles)

-- نقش کاربر جاری از روی پروفایل (کاربر غیرفعال یا بدون ورود = 'none')
-- SECURITY DEFINER تا خواندن profiles داخل خودش گرفتار RLS نشود.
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

create or replace function public.is_manager_or_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.current_app_role() in ('admin', 'manager');
$$;

create or replace function public.is_active_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.current_app_role() in ('admin', 'manager', 'cashier', 'barista');
$$;

-- تنظیمات کافه: فقط یک ردیف مجاز است (id همیشه true)
create table public.settings (
  id boolean primary key default true check (id),
  cafe_name text not null default 'کافه تاک‌یارد',
  currency text not null default 'IRT' check (currency in ('IRT')),
  timezone text not null default 'Asia/Tehran',
  low_stock_alert boolean not null default true,
  extra jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null
);

create table public.payment_methods (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  code text not null unique,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- منو و دستور پخت ----------

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  description text,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  category_id uuid references public.categories (id) on delete set null,
  name text not null,
  description text,
  price numeric(14, 2) not null default 0 check (price >= 0),
  cost_cache numeric(14, 2) not null default 0 check (cost_cache >= 0),
  margin_cache numeric(5, 2),
  is_active boolean not null default true,
  image_url text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.product_price_history (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  old_price numeric(14, 2),
  new_price numeric(14, 2) not null,
  reason text,
  changed_by uuid references public.profiles (id) on delete set null,
  changed_at timestamptz not null default now()
);

create table public.suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  contact_name text,
  phone text,
  address text,
  notes text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.ingredients (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  unit text not null check (unit in ('g', 'ml', 'unit')),
  low_stock_threshold numeric(14, 3) not null default 0 check (low_stock_threshold >= 0),
  default_supplier_id uuid references public.suppliers (id) on delete set null,
  average_cost numeric(14, 4) not null default 0 check (average_cost >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.ingredient_pack_sizes (
  id uuid primary key default gen_random_uuid(),
  ingredient_id uuid not null references public.ingredients (id) on delete cascade,
  label text not null,
  base_quantity numeric(14, 3) not null check (base_quantity > 0),
  purchase_price numeric(14, 2) check (purchase_price >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (ingredient_id, label)
);

create table public.recipes (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null unique references public.products (id) on delete cascade,
  yield_quantity numeric(14, 3) not null default 1 check (yield_quantity > 0),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.recipe_items (
  id uuid primary key default gen_random_uuid(),
  recipe_id uuid not null references public.recipes (id) on delete cascade,
  ingredient_id uuid not null references public.ingredients (id) on delete restrict,
  quantity numeric(14, 3) not null check (quantity > 0),
  is_optional boolean not null default false,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.customization_groups (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  name text not null,
  is_required boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table public.customization_options (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.customization_groups (id) on delete cascade,
  name text not null,
  price_delta numeric(14, 2) not null default 0 check (price_delta >= 0),
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

-- ---------- انبار و خرید ----------

create table public.inventory_items (
  id uuid primary key default gen_random_uuid(),
  ingredient_id uuid not null references public.ingredients (id) on delete cascade,
  packaging_type text not null default 'sealed'
    check (packaging_type in ('sealed', 'opened')),
  quantity numeric(14, 3) not null default 0 check (quantity >= 0),
  unit_count integer not null default 0 check (unit_count >= 0),
  pack_size_id uuid references public.ingredient_pack_sizes (id) on delete set null,
  expiry_date date,
  location text,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- تاریخچه حرکت موجودی — فقط درج می‌شود (بدون سیاست ویرایش/حذف)
create table public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  ingredient_id uuid not null references public.ingredients (id) on delete restrict,
  movement_type text not null
    check (movement_type in ('purchase', 'usage', 'waste', 'adjustment', 'return')),
  quantity numeric(14, 3) not null,
  unit_cost numeric(14, 4) not null default 0 check (unit_cost >= 0),
  reference_type text check (reference_type in ('purchase', 'order', 'waste', 'manual', 'backup')),
  reference_id uuid,
  reason text,
  performed_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.purchases (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid references public.suppliers (id) on delete set null,
  purchase_date date not null default current_date,
  invoice_no text,
  total_amount numeric(14, 2) not null default 0 check (total_amount >= 0),
  note text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.purchase_items (
  id uuid primary key default gen_random_uuid(),
  purchase_id uuid not null references public.purchases (id) on delete cascade,
  ingredient_id uuid not null references public.ingredients (id) on delete restrict,
  quantity numeric(14, 3) not null check (quantity > 0),
  unit text not null check (unit in ('g', 'ml', 'unit')),
  unit_price numeric(14, 4) not null default 0 check (unit_price >= 0),
  pack_size_id uuid references public.ingredient_pack_sizes (id) on delete set null,
  total_price numeric(14, 2) not null default 0 check (total_price >= 0),
  created_at timestamptz not null default now()
);

-- ---------- سفارش‌ها ----------

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_no text not null unique,
  type text not null check (type in ('dine_in', 'takeaway')),
  table_no text,
  status text not null default 'open' check (status in ('open', 'paid', 'cancelled')),
  cashier_id uuid references public.profiles (id) on delete set null,
  waiter_id uuid references public.profiles (id) on delete set null,
  subtotal numeric(14, 2) not null default 0 check (subtotal >= 0),
  discount_amount numeric(14, 2) not null default 0 check (discount_amount >= 0),
  discount_reason text,
  total numeric(14, 2) generated always as (greatest(subtotal - discount_amount, 0)) stored,
  note text,
  placed_at timestamptz not null default now(),
  paid_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- اقلام سفارش: نام، قیمت فروش و بهای تمام‌شده در لحظه ثبت «اسنپ‌شات» می‌شوند
create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  product_id uuid references public.products (id) on delete set null,
  product_name text not null,
  quantity integer not null check (quantity > 0),
  unit_price numeric(14, 2) not null check (unit_price >= 0),
  unit_cost numeric(14, 2) not null default 0 check (unit_cost >= 0),
  line_total numeric(14, 2) generated always as (quantity * unit_price) stored,
  note text,
  snapshot_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table public.order_item_modifiers (
  id uuid primary key default gen_random_uuid(),
  order_item_id uuid not null references public.order_items (id) on delete cascade,
  option_id uuid references public.customization_options (id) on delete set null,
  name text not null,
  price_delta numeric(14, 2) not null default 0,
  created_at timestamptz not null default now()
);

create table public.order_payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  method_id uuid not null references public.payment_methods (id) on delete restrict,
  amount numeric(14, 2) not null check (amount > 0),
  paid_at timestamptz not null default now(),
  received_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.order_status_history (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  status text not null,
  note text,
  changed_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

-- ---------- ضایعات و هزینه‌ها ----------

create table public.waste_records (
  id uuid primary key default gen_random_uuid(),
  ingredient_id uuid not null references public.ingredients (id) on delete restrict,
  category text not null
    check (category in ('mistake', 'spoiled', 'expired', 'spilled', 'staff', 'other')),
  quantity numeric(14, 3) not null check (quantity > 0),
  unit_cost numeric(14, 4) not null default 0 check (unit_cost >= 0),
  estimated_cost numeric(14, 2) generated always as (round(quantity * unit_cost, 2)) stored,
  reason text not null,
  recorded_by uuid references public.profiles (id) on delete set null,
  occurred_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.expense_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  code text not null unique,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.expense_categories (id) on delete restrict,
  amount numeric(14, 2) not null check (amount > 0),
  incurred_date date not null default current_date,
  is_recurring boolean not null default false,
  recurrence text not null default 'none' check (recurrence in ('none', 'monthly', 'weekly')),
  description text,
  receipt_url text,
  recorded_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- سیستم ----------

create table public.backups (
  id uuid primary key default gen_random_uuid(),
  file_path text not null,
  format text not null check (format in ('json', 'csv')),
  size_bytes bigint not null default 0 check (size_bytes >= 0),
  row_counts jsonb not null default '{}'::jsonb,
  status text not null default 'ok' check (status in ('ok', 'corrupt', 'failed')),
  note text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

-- تاریخچه ممیزی — فقط درج از طریق تابع log_audit؛ بدون سیاست ویرایش/حذف
create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles (id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  before jsonb,
  after jsonb,
  created_at timestamptz not null default now()
);

-- ============================================================================
-- ۲) ایندکس‌ها
-- ============================================================================

create index idx_products_category on public.products (category_id);
create index idx_product_price_history_product on public.product_price_history (product_id, changed_at desc);
create index idx_recipe_items_recipe on public.recipe_items (recipe_id);
create index idx_recipe_items_ingredient on public.recipe_items (ingredient_id);
create index idx_inventory_items_ingredient on public.inventory_items (ingredient_id);
create index idx_inventory_movements_ingredient on public.inventory_movements (ingredient_id, created_at desc);
create index idx_inventory_movements_reference on public.inventory_movements (reference_type, reference_id);
create index idx_purchases_date on public.purchases (purchase_date desc);
create index idx_purchase_items_purchase on public.purchase_items (purchase_id);
create index idx_orders_placed_at on public.orders (placed_at desc);
create index idx_orders_status on public.orders (status);
create index idx_orders_waiter on public.orders (waiter_id);
create index idx_order_items_order on public.order_items (order_id);
create index idx_order_payments_order on public.order_payments (order_id);
create index idx_order_status_history_order on public.order_status_history (order_id);
create index idx_waste_occurred on public.waste_records (occurred_at desc);
create index idx_expenses_date on public.expenses (incurred_date desc);
create index idx_audit_created on public.audit_logs (created_at desc);
create index idx_audit_entity on public.audit_logs (entity_type, entity_id);

-- ============================================================================
-- ۳) تریگرها
-- ============================================================================

-- updated_at خودکار
create trigger trg_profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();
create trigger trg_settings_updated_at before update on public.settings
  for each row execute function public.set_updated_at();
create trigger trg_payment_methods_updated_at before update on public.payment_methods
  for each row execute function public.set_updated_at();
create trigger trg_categories_updated_at before update on public.categories
  for each row execute function public.set_updated_at();
create trigger trg_products_updated_at before update on public.products
  for each row execute function public.set_updated_at();
create trigger trg_suppliers_updated_at before update on public.suppliers
  for each row execute function public.set_updated_at();
create trigger trg_ingredients_updated_at before update on public.ingredients
  for each row execute function public.set_updated_at();
create trigger trg_ingredient_pack_sizes_updated_at before update on public.ingredient_pack_sizes
  for each row execute function public.set_updated_at();
create trigger trg_recipes_updated_at before update on public.recipes
  for each row execute function public.set_updated_at();
create trigger trg_recipe_items_updated_at before update on public.recipe_items
  for each row execute function public.set_updated_at();
create trigger trg_inventory_items_updated_at before update on public.inventory_items
  for each row execute function public.set_updated_at();
create trigger trg_purchases_updated_at before update on public.purchases
  for each row execute function public.set_updated_at();
create trigger trg_orders_updated_at before update on public.orders
  for each row execute function public.set_updated_at();
create trigger trg_waste_records_updated_at before update on public.waste_records
  for each row execute function public.set_updated_at();
create trigger trg_expenses_updated_at before update on public.expenses
  for each row execute function public.set_updated_at();

-- ساخت خودکار پروفایل بعد از ساخت کاربر در Supabase Auth
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_full_name text;
begin
  v_full_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    split_part(coalesce(new.email, ''), '@', 1)
  );

  insert into public.profiles (id, full_name)
  values (new.id, v_full_name)
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ثبت خودکار تاریخچه تغییر قیمت فروش محصول
create or replace function public.log_product_price_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.price is distinct from old.price then
    insert into public.product_price_history (product_id, old_price, new_price, changed_by)
    values (new.id, old.price, new.price, auth.uid());
  end if;
  return new;
end;
$$;

create trigger trg_product_price_changed
  after update of price on public.products
  for each row execute function public.log_product_price_change();

-- ثبت تاریخچه ممیزی از طرف کاربر واردشده (actor همیشه از auth.uid می‌آید)
create or replace function public.log_audit(
  p_action text,
  p_entity_type text,
  p_entity_id uuid default null,
  p_before jsonb default null,
  p_after jsonb default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'authentication required';
  end if;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, before, after)
  values (auth.uid(), p_action, p_entity_type, p_entity_id, p_before, p_after);
end;
$$;

revoke all on function public.log_audit(text, text, uuid, jsonb, jsonb) from public, anon;
grant execute on function public.log_audit(text, text, uuid, jsonb, jsonb) to authenticated;

-- ============================================================================
-- ۴) فعال‌سازی Row Level Security روی همه جدول‌ها
-- ============================================================================

alter table public.profiles enable row level security;
alter table public.settings enable row level security;
alter table public.payment_methods enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.product_price_history enable row level security;
alter table public.suppliers enable row level security;
alter table public.ingredients enable row level security;
alter table public.ingredient_pack_sizes enable row level security;
alter table public.recipes enable row level security;
alter table public.recipe_items enable row level security;
alter table public.customization_groups enable row level security;
alter table public.customization_options enable row level security;
alter table public.inventory_items enable row level security;
alter table public.inventory_movements enable row level security;
alter table public.purchases enable row level security;
alter table public.purchase_items enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_item_modifiers enable row level security;
alter table public.order_payments enable row level security;
alter table public.order_status_history enable row level security;
alter table public.waste_records enable row level security;
alter table public.expense_categories enable row level security;
alter table public.expenses enable row level security;
alter table public.backups enable row level security;
alter table public.audit_logs enable row level security;

-- ============================================================================
-- ۵) سیاست‌های RLS
-- مدیر: همه‌چیز | سرپرست: عملیات روزانه و گزارش‌ها | صندوق‌دار: سفارش و خواندن منو/انبار
-- گارسون: سفارش‌های خودش، مشاهده منو/انبار، ثبت ضایعات
-- ============================================================================

-- ---------- profiles ----------
create policy "profiles_select_own_or_manager"
  on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_manager_or_admin());

create policy "profiles_update_admin"
  on public.profiles for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ---------- settings ----------
create policy "settings_select_staff"
  on public.settings for select to authenticated
  using (public.is_manager_or_admin() or public.current_app_role() = 'cashier');

create policy "settings_insert_managers"
  on public.settings for insert to authenticated
  with check (public.is_manager_or_admin());

create policy "settings_update_managers"
  on public.settings for update to authenticated
  using (public.is_manager_or_admin())
  with check (public.is_manager_or_admin());

-- ---------- payment_methods ----------
create policy "payment_methods_select_staff"
  on public.payment_methods for select to authenticated
  using (public.is_manager_or_admin() or public.current_app_role() = 'cashier');

create policy "payment_methods_insert_managers"
  on public.payment_methods for insert to authenticated
  with check (public.is_manager_or_admin());

create policy "payment_methods_update_managers"
  on public.payment_methods for update to authenticated
  using (public.is_manager_or_admin())
  with check (public.is_manager_or_admin());

-- ---------- categories / products ----------
create policy "categories_select_staff"
  on public.categories for select to authenticated
  using (public.is_active_staff());

create policy "categories_insert_managers"
  on public.categories for insert to authenticated
  with check (public.is_manager_or_admin());

create policy "categories_update_managers"
  on public.categories for update to authenticated
  using (public.is_manager_or_admin())
  with check (public.is_manager_or_admin());

create policy "products_select_staff"
  on public.products for select to authenticated
  using (public.is_active_staff());

create policy "products_insert_managers"
  on public.products for insert to authenticated
  with check (public.is_manager_or_admin());

create policy "products_update_managers"
  on public.products for update to authenticated
  using (public.is_manager_or_admin())
  with check (public.is_manager_or_admin());

-- تاریخچه قیمت فقط خواندنی است؛ درج آن با تریگر (SECURITY DEFINER) انجام می‌شود
create policy "product_price_history_select_staff"
  on public.product_price_history for select to authenticated
  using (public.is_active_staff());

-- ---------- suppliers / ingredients / pack sizes / recipes ----------
create policy "suppliers_select_staff"
  on public.suppliers for select to authenticated
  using (public.is_active_staff());

create policy "suppliers_insert_managers"
  on public.suppliers for insert to authenticated
  with check (public.is_manager_or_admin());

create policy "suppliers_update_managers"
  on public.suppliers for update to authenticated
  using (public.is_manager_or_admin())
  with check (public.is_manager_or_admin());

create policy "ingredients_select_staff"
  on public.ingredients for select to authenticated
  using (public.is_active_staff());

create policy "ingredients_insert_managers"
  on public.ingredients for insert to authenticated
  with check (public.is_manager_or_admin());

create policy "ingredients_update_managers"
  on public.ingredients for update to authenticated
  using (public.is_manager_or_admin())
  with check (public.is_manager_or_admin());

create policy "ingredient_pack_sizes_select_staff"
  on public.ingredient_pack_sizes for select to authenticated
  using (public.is_active_staff());

create policy "ingredient_pack_sizes_insert_managers"
  on public.ingredient_pack_sizes for insert to authenticated
  with check (public.is_manager_or_admin());

create policy "ingredient_pack_sizes_update_managers"
  on public.ingredient_pack_sizes for update to authenticated
  using (public.is_manager_or_admin())
  with check (public.is_manager_or_admin());

create policy "ingredient_pack_sizes_delete_managers"
  on public.ingredient_pack_sizes for delete to authenticated
  using (public.is_manager_or_admin());

create policy "recipes_select_staff"
  on public.recipes for select to authenticated
  using (public.is_active_staff());

create policy "recipes_insert_managers"
  on public.recipes for insert to authenticated
  with check (public.is_manager_or_admin());

create policy "recipes_update_managers"
  on public.recipes for update to authenticated
  using (public.is_manager_or_admin())
  with check (public.is_manager_or_admin());

create policy "recipe_items_select_staff"
  on public.recipe_items for select to authenticated
  using (public.is_active_staff());

create policy "recipe_items_insert_managers"
  on public.recipe_items for insert to authenticated
  with check (public.is_manager_or_admin());

create policy "recipe_items_update_managers"
  on public.recipe_items for update to authenticated
  using (public.is_manager_or_admin())
  with check (public.is_manager_or_admin());

create policy "recipe_items_delete_managers"
  on public.recipe_items for delete to authenticated
  using (public.is_manager_or_admin());

-- ---------- customization ----------
create policy "customization_groups_select_staff"
  on public.customization_groups for select to authenticated
  using (public.is_active_staff());

create policy "customization_groups_insert_managers"
  on public.customization_groups for insert to authenticated
  with check (public.is_manager_or_admin());

create policy "customization_groups_update_managers"
  on public.customization_groups for update to authenticated
  using (public.is_manager_or_admin())
  with check (public.is_manager_or_admin());

create policy "customization_groups_delete_managers"
  on public.customization_groups for delete to authenticated
  using (public.is_manager_or_admin());

create policy "customization_options_select_staff"
  on public.customization_options for select to authenticated
  using (public.is_active_staff());

create policy "customization_options_insert_managers"
  on public.customization_options for insert to authenticated
  with check (public.is_manager_or_admin());

create policy "customization_options_update_managers"
  on public.customization_options for update to authenticated
  using (public.is_manager_or_admin())
  with check (public.is_manager_or_admin());

create policy "customization_options_delete_managers"
  on public.customization_options for delete to authenticated
  using (public.is_manager_or_admin());

-- ---------- inventory ----------
create policy "inventory_items_select_staff"
  on public.inventory_items for select to authenticated
  using (public.is_active_staff());

create policy "inventory_items_insert_managers"
  on public.inventory_items for insert to authenticated
  with check (public.is_manager_or_admin());

create policy "inventory_items_update_managers"
  on public.inventory_items for update to authenticated
  using (public.is_manager_or_admin())
  with check (public.is_manager_or_admin());

-- حرکت‌های موجودی فقط افزودنی‌اند (بدون سیاست update/delete)
create policy "inventory_movements_select_staff"
  on public.inventory_movements for select to authenticated
  using (public.is_active_staff());

create policy "inventory_movements_insert_managers"
  on public.inventory_movements for insert to authenticated
  with check (public.is_manager_or_admin());

-- ---------- purchases ----------
create policy "purchases_select_staff"
  on public.purchases for select to authenticated
  using (public.is_active_staff());

create policy "purchases_insert_managers"
  on public.purchases for insert to authenticated
  with check (public.is_manager_or_admin());

create policy "purchases_update_managers"
  on public.purchases for update to authenticated
  using (public.is_manager_or_admin())
  with check (public.is_manager_or_admin());

create policy "purchase_items_select_staff"
  on public.purchase_items for select to authenticated
  using (public.is_active_staff());

create policy "purchase_items_insert_managers"
  on public.purchase_items for insert to authenticated
  with check (public.is_manager_or_admin());

create policy "purchase_items_update_managers"
  on public.purchase_items for update to authenticated
  using (public.is_manager_or_admin())
  with check (public.is_manager_or_admin());

-- ---------- orders ----------
create policy "orders_select_staff"
  on public.orders for select to authenticated
  using (
    public.is_manager_or_admin()
    or public.current_app_role() = 'cashier'
    or (public.current_app_role() = 'barista' and waiter_id = auth.uid())
  );

create policy "orders_insert_cashier"
  on public.orders for insert to authenticated
  with check (public.is_manager_or_admin() or public.current_app_role() = 'cashier');

create policy "orders_update_cashier"
  on public.orders for update to authenticated
  using (public.is_manager_or_admin() or public.current_app_role() = 'cashier')
  with check (public.is_manager_or_admin() or public.current_app_role() = 'cashier');

-- اقلام و پرداخت‌ها: دید تابع سفارش‌های قابل‌مشاهده؛ نوشتن برای صندوق‌دار و مدیران
create policy "order_items_select_by_order"
  on public.order_items for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id));

create policy "order_items_insert_cashier"
  on public.order_items for insert to authenticated
  with check (public.is_manager_or_admin() or public.current_app_role() = 'cashier');

create policy "order_items_update_cashier"
  on public.order_items for update to authenticated
  using (public.is_manager_or_admin() or public.current_app_role() = 'cashier')
  with check (public.is_manager_or_admin() or public.current_app_role() = 'cashier');

create policy "order_items_delete_cashier"
  on public.order_items for delete to authenticated
  using (public.is_manager_or_admin() or public.current_app_role() = 'cashier');

create policy "order_item_modifiers_select_by_item"
  on public.order_item_modifiers for select to authenticated
  using (exists (select 1 from public.order_items oi where oi.id = order_item_id));

create policy "order_item_modifiers_insert_cashier"
  on public.order_item_modifiers for insert to authenticated
  with check (public.is_manager_or_admin() or public.current_app_role() = 'cashier');

create policy "order_item_modifiers_delete_cashier"
  on public.order_item_modifiers for delete to authenticated
  using (public.is_manager_or_admin() or public.current_app_role() = 'cashier');

create policy "order_payments_select_by_order"
  on public.order_payments for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id));

create policy "order_payments_insert_cashier"
  on public.order_payments for insert to authenticated
  with check (public.is_manager_or_admin() or public.current_app_role() = 'cashier');

create policy "order_status_history_select_by_order"
  on public.order_status_history for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id));

create policy "order_status_history_insert_cashier"
  on public.order_status_history for insert to authenticated
  with check (public.is_manager_or_admin() or public.current_app_role() = 'cashier');

-- ---------- waste ----------
create policy "waste_records_select_staff"
  on public.waste_records for select to authenticated
  using (public.is_active_staff());

create policy "waste_records_insert_staff"
  on public.waste_records for insert to authenticated
  with check (public.is_active_staff());

create policy "waste_records_update_managers"
  on public.waste_records for update to authenticated
  using (public.is_manager_or_admin())
  with check (public.is_manager_or_admin());

-- ---------- expenses ----------
create policy "expense_categories_select_managers"
  on public.expense_categories for select to authenticated
  using (public.is_manager_or_admin());

create policy "expense_categories_insert_managers"
  on public.expense_categories for insert to authenticated
  with check (public.is_manager_or_admin());

create policy "expense_categories_update_managers"
  on public.expense_categories for update to authenticated
  using (public.is_manager_or_admin())
  with check (public.is_manager_or_admin());

create policy "expenses_select_managers"
  on public.expenses for select to authenticated
  using (public.is_manager_or_admin());

create policy "expenses_insert_managers"
  on public.expenses for insert to authenticated
  with check (public.is_manager_or_admin());

create policy "expenses_update_managers"
  on public.expenses for update to authenticated
  using (public.is_manager_or_admin())
  with check (public.is_manager_or_admin());

-- ---------- backups / audit ----------
create policy "backups_select_managers"
  on public.backups for select to authenticated
  using (public.is_manager_or_admin());

create policy "backups_insert_managers"
  on public.backups for insert to authenticated
  with check (public.is_manager_or_admin());

create policy "backups_update_managers"
  on public.backups for update to authenticated
  using (public.is_manager_or_admin())
  with check (public.is_manager_or_admin());

create policy "backups_delete_managers"
  on public.backups for delete to authenticated
  using (public.is_manager_or_admin());

create policy "audit_logs_select_managers"
  on public.audit_logs for select to authenticated
  using (public.is_manager_or_admin());

-- ============================================================================
-- ۶) داده‌های مرجع (بدون داده نمونه ساختگی)
-- ============================================================================

insert into public.settings (id) values (true) on conflict (id) do nothing;

insert into public.payment_methods (name, code, sort_order) values
  ('نقدی', 'cash', 1),
  ('کارت‌خوان', 'card', 2),
  ('سایر', 'other', 3)
on conflict (code) do nothing;

insert into public.expense_categories (name, code) values
  ('اجاره', 'rent'),
  ('حقوق و دستمزد', 'salary'),
  ('قبوض (برق، آب، گاز)', 'utilities'),
  ('اینترنت', 'internet'),
  ('تعمیرات', 'repair'),
  ('سایر', 'other')
on conflict (code) do nothing;
