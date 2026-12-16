-- ============================================================================
-- تاک‌یارد — مهاجرت کامل امکانات (M2 تا M7)
-- ----------------------------------------------------------------------------
-- تغییرات افزایشی و غیرمخرب:
--   * ستون‌های تکمیلی محصولات (اندازه/فصلی)، خرید (ارسال/تخفیف/مبلغ نهایی)،
--     دسته هزینه (ثابت/متغیر)، پشتیبان (چک‌سام/نسخه برنامه)
--   * جدول user_devices برای محدودیت حداکثر ۴ دستگاه هم‌زمان
--   * باکت خصوصی backups در Storage
--   * توابع تراکنشی (SECURITY DEFINER) برای سفارش، پرداخت، لغو، خرید، ضایعات،
--     اصلاح موجودی و محاسبه بهای تمام‌شده
-- ============================================================================

-- ============================================================================
-- ۱) ستون‌های جدید
-- ============================================================================

alter table public.products
  add column if not exists size_label text,
  add column if not exists is_seasonal boolean not null default false,
  add column if not exists season_note text;

alter table public.purchases
  add column if not exists shipping_amount numeric(14, 2) not null default 0
    check (shipping_amount >= 0),
  add column if not exists discount_amount numeric(14, 2) not null default 0
    check (discount_amount >= 0);

alter table public.purchases
  add column if not exists grand_total numeric(14, 2)
    generated always as (greatest(total_amount + shipping_amount - discount_amount, 0)) stored;

alter table public.expense_categories
  add column if not exists kind text not null default 'variable'
    check (kind in ('fixed', 'variable'));

update public.expense_categories set kind = 'fixed'
  where code in ('rent', 'salary', 'utilities', 'internet');
update public.expense_categories set kind = 'variable'
  where code in ('repair', 'other');

alter table public.backups
  add column if not exists checksum text,
  add column if not exists app_version text;

-- ============================================================================
-- ۲) دستگاه‌های کاربران (حداکثر ۴ دستگاه هم‌زمان)
-- ============================================================================

create table if not exists public.user_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  device_key text not null,
  user_agent text,
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (user_id, device_key)
);

alter table public.user_devices enable row level security;

create policy "admin_all" on public.user_devices for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "staff_select_own_devices" on public.user_devices for select to authenticated
  using (public.is_staff() and user_id = auth.uid());

grant select, insert, update, delete on table public.user_devices to authenticated, service_role;
grant select on table public.user_devices to anon;

-- ============================================================================
-- ۳) باکت خصوصی پشتیبان‌گیری
-- ============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('backups', 'backups', false, 52428800, array['application/json', 'text/csv'])
on conflict (id) do nothing;

-- ============================================================================
-- ۴) توابع داخلی (فقط از داخل توابع SECURITY DEFINER دیگر فراخوانی می‌شوند)
-- ============================================================================

-- محاسبه مجدد هزینه و حاشیه سود همه محصولات از روی دستور پخت و میانگین بهای مواد
create or replace function public._recalc_product_costs_internal()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.products p
  set
    cost_cache = round(coalesce(s.cost, 0), 2),
    margin_cache = case
      when p.price > 0 then round(((p.price - coalesce(s.cost, 0)) / p.price) * 100, 2)
      else null
    end
  from (
    select
      p2.id,
      case
        when r.id is null then 0
        else sum(coalesce(ri.quantity, 0) * coalesce(i.average_cost, 0)) / greatest(coalesce(r.yield_quantity, 1), 0.0001)
      end as cost
    from public.products p2
    left join public.recipes r on r.product_id = p2.id
    left join public.recipe_items ri on ri.recipe_id = r.id
    left join public.ingredients i on i.id = ri.ingredient_id
    group by p2.id, r.id, r.yield_quantity
  ) s
  where p.id = s.id;
end;
$$;

revoke all on function public._recalc_product_costs_internal() from public, anon, authenticated;

-- افزودن موجودی (خرید، برگشت، اصلاح افزایشی) همراه با ثبت حرکت
create or replace function public._add_stock(
  p_ingredient_id uuid,
  p_quantity numeric,
  p_unit_cost numeric,
  p_movement_type text,
  p_reference_type text,
  p_reference_id uuid,
  p_reason text,
  p_packaging_type text default 'sealed',
  p_unit_count integer default 1,
  p_pack_size_id uuid default null,
  p_expiry_date date default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_quantity <= 0 then
    return;
  end if;

  insert into public.inventory_items (
    ingredient_id, packaging_type, quantity, unit_count, pack_size_id, expiry_date
  ) values (
    p_ingredient_id,
    case when p_packaging_type = 'opened' then 'opened' else 'sealed' end,
    p_quantity,
    greatest(coalesce(p_unit_count, 1), 1),
    p_pack_size_id,
    p_expiry_date
  );

  insert into public.inventory_movements (
    ingredient_id, movement_type, quantity, unit_cost, reference_type, reference_id, reason, performed_by
  ) values (
    p_ingredient_id,
    p_movement_type,
    p_quantity,
    coalesce(p_unit_cost, 0),
    p_reference_type,
    p_reference_id,
    p_reason,
    auth.uid()
  );
end;
$$;

revoke all on function public._add_stock(uuid, numeric, numeric, text, text, uuid, text, text, integer, uuid, date) from public, anon, authenticated;

-- کسر موجودی (مصرف سفارش، ضایعات، اصلاح کاهشی) با جلوگیری از منفی شدن
create or replace function public._consume_stock(
  p_ingredient_id uuid,
  p_quantity numeric,
  p_movement_type text,
  p_reference_type text,
  p_reference_id uuid,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_remaining numeric := p_quantity;
  v_row record;
  v_take numeric;
  v_unit_cost numeric := 0;
  v_name text;
  v_available numeric;
  v_new_qty numeric;
  v_new_unit_count integer;
begin
  if p_quantity <= 0 then
    return;
  end if;

  select name, average_cost into v_name, v_unit_cost
  from public.ingredients where id = p_ingredient_id;
  if not found then
    raise exception 'ماده اولیه یافت نشد';
  end if;

  select coalesce(sum(quantity), 0) into v_available
  from public.inventory_items where ingredient_id = p_ingredient_id;

  if v_available < p_quantity then
    raise exception 'موجودی کافی نیست: % (موجود %، نیاز %)', v_name, v_available, p_quantity;
  end if;

  for v_row in
    select
      ii.id,
      ii.quantity,
      ii.packaging_type,
      ii.unit_count,
      (select ips.base_quantity from public.ingredient_pack_sizes ips where ips.id = ii.pack_size_id) as base_quantity
    from public.inventory_items ii
    where ii.ingredient_id = p_ingredient_id and ii.quantity > 0
    order by
      case when ii.packaging_type = 'opened' then 0 else 1 end,
      ii.expiry_date nulls last,
      ii.created_at
    for update
  loop
    exit when v_remaining <= 0;

    v_take := least(v_row.quantity, v_remaining);
    v_new_qty := v_row.quantity - v_take;

    if v_new_qty <= 0 then
      v_new_unit_count := 0;
    elsif v_row.base_quantity is not null and v_row.base_quantity > 0 then
      v_new_unit_count := greatest(ceil(v_new_qty / v_row.base_quantity), 1)::integer;
    else
      v_new_unit_count := greatest(v_row.unit_count, 1);
    end if;

    update public.inventory_items
    set
      quantity = v_new_qty,
      packaging_type = case when v_new_qty <= 0 then packaging_type else 'opened' end,
      unit_count = v_new_unit_count
    where id = v_row.id;

    insert into public.inventory_movements (
      ingredient_id, movement_type, quantity, unit_cost, reference_type, reference_id, reason, performed_by
    ) values (
      p_ingredient_id, p_movement_type, -v_take, v_unit_cost, p_reference_type, p_reference_id, p_reason, auth.uid()
    );

    v_remaining := v_remaining - v_take;
  end loop;

  if v_remaining > 0 then
    raise exception 'موجودی کافی نیست: %', v_name;
  end if;
end;
$$;

revoke all on function public._consume_stock(uuid, numeric, text, text, uuid, text) from public, anon, authenticated;

-- ============================================================================
-- ۵) توابع عمومی (RPC) قابل فراخوانی توسط کاربران واردشده
-- ============================================================================

-- محاسبه مجدد بهای تمام‌شده (فقط مدیر)
create or replace function public.recalc_product_costs()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    raise exception 'forbidden';
  end if;
  perform public._recalc_product_costs_internal();
end;
$$;

revoke all on function public.recalc_product_costs() from public, anon;
grant execute on function public.recalc_product_costs() to authenticated, service_role;

-- ثبت سفارش کامل (سفارش + اقلام + افزودنی‌ها + کسر موجودی + پرداخت‌ها) — اتمیک
create or replace function public.create_order(
  p_type text,
  p_table_no text default null,
  p_note text default null,
  p_discount_amount numeric default 0,
  p_discount_reason text default null,
  p_items jsonb default '[]'::jsonb,
  p_payments jsonb default '[]'::jsonb,
  p_created_by uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order_id uuid;
  v_order_item_id uuid;
  v_order_no text;
  v_creator uuid;
  v_item jsonb;
  v_mod jsonb;
  v_pay jsonb;
  v_prod record;
  v_opt record;
  v_req record;
  v_product_id uuid;
  v_qty integer;
  v_mod_delta numeric;
  v_subtotal numeric := 0;
  v_total numeric := 0;
  v_paid numeric := 0;
  v_discount numeric := greatest(coalesce(p_discount_amount, 0), 0);
  v_option_id uuid;
  v_method uuid;
  v_amount numeric;
  v_status text;
  v_unit_price numeric;
begin
  if not (public.is_admin() or public.is_staff()) then
    raise exception 'forbidden';
  end if;
  if p_type not in ('dine_in', 'takeaway') then
    raise exception 'نوع سفارش نامعتبر است';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'سفارش باید حداقل یک قلم داشته باشد';
  end if;

  v_creator := case when public.is_admin() and p_created_by is not null then p_created_by else auth.uid() end;
  if not exists (select 1 from public.profiles p where p.id = v_creator and p.is_active) then
    raise exception 'کاربر ثبت‌کننده معتبر نیست';
  end if;

  v_order_no := 'ORD-' || to_char(now() at time zone 'Asia/Tehran', 'YYMMDD-HH24MISS') || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 4);

  insert into public.orders (order_no, type, table_no, status, created_by, note, subtotal, discount_amount, discount_reason, placed_at)
  values (
    v_order_no, p_type, nullif(trim(coalesce(p_table_no, '')), ''), 'open', v_creator,
    nullif(trim(coalesce(p_note, '')), ''), 0, v_discount,
    nullif(trim(coalesce(p_discount_reason, '')), ''), now()
  )
  returning id into v_order_id;

  -- اقلام سفارش
  for v_item in select elem from jsonb_array_elements(p_items) as t(elem)
  loop
    v_product_id := nullif(v_item ->> 'product_id', '')::uuid;
    v_qty := coalesce((v_item ->> 'quantity')::integer, 0);
    if v_product_id is null or v_qty <= 0 then
      raise exception 'قلم سفارش نامعتبر است';
    end if;

    select id, name, price, cost_cache, is_active into v_prod
    from public.products where id = v_product_id and deleted_at is null;
    if not found then
      raise exception 'محصول یافت نشد';
    end if;
    if not v_prod.is_active and not public.is_admin() then
      raise exception 'محصول «%» غیرفعال است', v_prod.name;
    end if;

    -- مرحله ۱: اعتبارسنجی افزودنی‌ها و محاسبه اختلاف قیمت
    v_mod_delta := 0;
    if v_item ? 'modifiers' then
      for v_mod in select elem from jsonb_array_elements(coalesce(v_item -> 'modifiers', '[]'::jsonb)) as t(elem)
      loop
        v_option_id := nullif(v_mod ->> 'option_id', '')::uuid;
        if v_option_id is null then
          raise exception 'گزینه افزودنی نامعتبر است';
        end if;
        select o.name, o.price_delta into v_opt
        from public.customization_options o
        join public.customization_groups g on g.id = o.group_id
        where o.id = v_option_id and o.is_active and g.product_id = v_product_id;
        if not found then
          raise exception 'گزینه افزودنی برای این محصول یافت نشد';
        end if;
        v_mod_delta := v_mod_delta + coalesce(v_opt.price_delta, 0);
      end loop;
    end if;

    v_unit_price := v_prod.price + v_mod_delta;

    insert into public.order_items (order_id, product_id, product_name, quantity, unit_price, unit_cost, note)
    values (
      v_order_id, v_prod.id, v_prod.name, v_qty, v_unit_price,
      coalesce(v_prod.cost_cache, 0),
      nullif(trim(coalesce(v_item ->> 'note', '')), '')
    )
    returning id into v_order_item_id;

    -- مرحله ۲: ثبت افزودنی‌ها با مقادیر معتبر پایگاه داده
    if v_item ? 'modifiers' then
      for v_mod in select elem from jsonb_array_elements(coalesce(v_item -> 'modifiers', '[]'::jsonb)) as t(elem)
      loop
        v_option_id := (v_mod ->> 'option_id')::uuid;
        select o.name, o.price_delta into v_opt
        from public.customization_options o
        join public.customization_groups g on g.id = o.group_id
        where o.id = v_option_id and o.is_active and g.product_id = v_product_id;

        insert into public.order_item_modifiers (order_item_id, option_id, name, price_delta)
        values (v_order_item_id, v_option_id, v_opt.name, v_opt.price_delta);
      end loop;
    end if;

    v_subtotal := v_subtotal + (v_qty * v_unit_price);
  end loop;

  update public.orders set subtotal = round(v_subtotal, 2) where id = v_order_id;
  select total into v_total from public.orders where id = v_order_id;

  -- کسر خودکار موجودی بر اساس دستور پخت (کلیه مراحل داخل یک تراکنش است)
  for v_req in
    select
      ri.ingredient_id,
      sum(oi.quantity * ri.quantity / greatest(coalesce(r.yield_quantity, 1), 0.0001)) as needed
    from public.order_items oi
    join public.recipes r on r.product_id = oi.product_id
    join public.recipe_items ri on ri.recipe_id = r.id
    where oi.order_id = v_order_id
    group by ri.ingredient_id
  loop
    perform public._consume_stock(
      v_req.ingredient_id, round(v_req.needed, 3), 'usage', 'order', v_order_id,
      'مصرف سفارش ' || v_order_no
    );
  end loop;

  -- پرداخت‌ها (تک یا تقسیمی)
  for v_pay in select elem from jsonb_array_elements(coalesce(p_payments, '[]'::jsonb)) as t(elem)
  loop
    v_method := nullif(v_pay ->> 'method_id', '')::uuid;
    v_amount := coalesce((v_pay ->> 'amount')::numeric, 0);
    if v_amount <= 0 then
      raise exception 'مبلغ پرداخت نامعتبر است';
    end if;
    if v_method is null or not exists (
      select 1 from public.payment_methods m
      where m.id = v_method and (m.is_active or public.is_admin())
    ) then
      raise exception 'روش پرداخت معتبر نیست';
    end if;
    insert into public.order_payments (order_id, method_id, amount, received_by)
    values (v_order_id, v_method, round(v_amount, 2), auth.uid());
    v_paid := v_paid + round(v_amount, 2);
  end loop;

  if v_paid > v_total + 0.001 then
    raise exception 'جمع پرداخت‌ها بیشتر از مبلغ سفارش است';
  end if;

  v_status := case when v_paid >= v_total - 0.001 then 'paid' else 'open' end;
  update public.orders
  set status = v_status, paid_at = case when v_status = 'paid' then now() else null end
  where id = v_order_id;

  insert into public.order_status_history (order_id, status, note, changed_by)
  values (v_order_id, 'open', 'ثبت سفارش', auth.uid());
  if v_status = 'paid' then
    insert into public.order_status_history (order_id, status, note, changed_by)
    values (v_order_id, 'paid', 'تسویه کامل', auth.uid());
  end if;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, after)
  values (
    auth.uid(), 'create', 'order', v_order_id,
    jsonb_build_object('order_no', v_order_no, 'total', v_total, 'paid', v_paid, 'status', v_status)
  );

  return v_order_id;
end;
$$;

revoke all on function public.create_order(text, text, text, numeric, text, jsonb, jsonb, uuid) from public, anon;
grant execute on function public.create_order(text, text, text, numeric, text, jsonb, jsonb, uuid) to authenticated, service_role;

-- افزودن پرداخت به سفارش باز و تسویه در صورت کامل شدن مبلغ
create or replace function public.add_order_payment(
  p_order_id uuid,
  p_payments jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order record;
  v_pay jsonb;
  v_method uuid;
  v_amount numeric;
  v_paid numeric;
  v_total numeric;
  v_status text;
begin
  if not (public.is_admin() or public.is_staff()) then
    raise exception 'forbidden';
  end if;

  select id, total, status, created_by, order_no into v_order
  from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'سفارش یافت نشد';
  end if;
  if v_order.status <> 'open' then
    raise exception 'فقط سفارش باز قابل پرداخت است';
  end if;
  if not public.is_admin() and not (public.is_staff() and v_order.created_by = auth.uid()) then
    raise exception 'forbidden';
  end if;
  if p_payments is null or jsonb_array_length(p_payments) = 0 then
    raise exception 'پرداختی وارد نشده است';
  end if;

  select coalesce(sum(amount), 0) into v_paid from public.order_payments where order_id = p_order_id;

  for v_pay in select elem from jsonb_array_elements(p_payments) as t(elem)
  loop
    v_method := nullif(v_pay ->> 'method_id', '')::uuid;
    v_amount := round(coalesce((v_pay ->> 'amount')::numeric, 0), 2);
    if v_amount <= 0 then
      raise exception 'مبلغ پرداخت نامعتبر است';
    end if;
    if v_method is null or not exists (
      select 1 from public.payment_methods m
      where m.id = v_method and (m.is_active or public.is_admin())
    ) then
      raise exception 'روش پرداخت معتبر نیست';
    end if;
    insert into public.order_payments (order_id, method_id, amount, received_by)
    values (p_order_id, v_method, v_amount, auth.uid());
    v_paid := v_paid + v_amount;
  end loop;

  v_total := v_order.total;
  if v_paid > v_total + 0.001 then
    raise exception 'جمع پرداخت‌ها بیشتر از مبلغ سفارش است';
  end if;

  v_status := case when v_paid >= v_total - 0.001 then 'paid' else 'open' end;
  if v_status = 'paid' then
    update public.orders set status = 'paid', paid_at = now() where id = p_order_id;
    insert into public.order_status_history (order_id, status, note, changed_by)
    values (p_order_id, 'paid', 'تسویه کامل', auth.uid());
  end if;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, after)
  values (
    auth.uid(), 'payment', 'order', p_order_id,
    jsonb_build_object('order_no', v_order.order_no, 'added', p_payments, 'paid_total', v_paid, 'status', v_status)
  );
end;
$$;

revoke all on function public.add_order_payment(uuid, jsonb) from public, anon;
grant execute on function public.add_order_payment(uuid, jsonb) to authenticated, service_role;

-- لغو سفارش: مدیر هر سفارش؛ کارمند فقط سفارش باز خودش (برگشت موجودی + تاریخچه)
create or replace function public.cancel_order(
  p_order_id uuid,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order record;
  v_req record;
begin
  if not (public.is_admin() or public.is_staff()) then
    raise exception 'forbidden';
  end if;

  select id, status, created_by, order_no into v_order
  from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'سفارش یافت نشد';
  end if;
  if v_order.status = 'cancelled' then
    raise exception 'این سفارش قبلاً لغو شده است';
  end if;
  if not public.is_admin() then
    if not (v_order.created_by = auth.uid() and v_order.status = 'open') then
      raise exception 'فقط سفارش باز خودتان را می‌توانید لغو کنید';
    end if;
  end if;
  if coalesce(trim(p_reason), '') = '' then
    raise exception 'دلیل لغو الزامی است';
  end if;

  -- برگشت موجودی مصرف‌شده بر اساس دستور پخت (سفارش‌های ثبت‌شده از این نسخه)
  for v_req in
    select
      ri.ingredient_id,
      sum(oi.quantity * ri.quantity / greatest(coalesce(r.yield_quantity, 1), 0.0001)) as needed
    from public.order_items oi
    join public.recipes r on r.product_id = oi.product_id
    join public.recipe_items ri on ri.recipe_id = r.id
    where oi.order_id = p_order_id
    group by ri.ingredient_id
  loop
    perform public._add_stock(
      v_req.ingredient_id,
      round(v_req.needed, 3),
      (select average_cost from public.ingredients where id = v_req.ingredient_id),
      'return', 'order', p_order_id,
      'برگشت موجودی لغو سفارش ' || v_order.order_no,
      'opened', 1, null, null
    );
  end loop;

  update public.orders set status = 'cancelled', cancelled_at = now() where id = p_order_id;
  insert into public.order_status_history (order_id, status, note, changed_by)
  values (p_order_id, 'cancelled', p_reason, auth.uid());
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, before, after)
  values (
    auth.uid(), 'cancel', 'order', p_order_id,
    jsonb_build_object('status', v_order.status),
    jsonb_build_object('status', 'cancelled', 'reason', p_reason)
  );
end;
$$;

revoke all on function public.cancel_order(uuid, text) from public, anon;
grant execute on function public.cancel_order(uuid, text) to authenticated, service_role;

-- ویرایش تخفیف سفارش باز (فقط مدیر)
create or replace function public.update_order_discount(
  p_order_id uuid,
  p_discount_amount numeric,
  p_discount_reason text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order record;
begin
  if not public.is_admin() then
    raise exception 'forbidden';
  end if;
  select id, status, subtotal, total, order_no into v_order
  from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'سفارش یافت نشد';
  end if;
  if v_order.status <> 'open' then
    raise exception 'فقط سفارش باز قابل ویرایش است';
  end if;
  if coalesce(p_discount_amount, 0) < 0 or coalesce(p_discount_amount, 0) > v_order.subtotal then
    raise exception 'مبلغ تخفیف نامعتبر است';
  end if;

  update public.orders
  set discount_amount = round(p_discount_amount, 2),
      discount_reason = nullif(trim(coalesce(p_discount_reason, '')), '')
  where id = p_order_id;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, before, after)
  values (
    auth.uid(), 'update', 'order', p_order_id,
    jsonb_build_object('subtotal', v_order.subtotal, 'total', v_order.total),
    jsonb_build_object('discount_amount', p_discount_amount, 'discount_reason', p_discount_reason)
  );
end;
$$;

revoke all on function public.update_order_discount(uuid, numeric, text) from public, anon;
grant execute on function public.update_order_discount(uuid, numeric, text) to authenticated, service_role;

-- ثبت خرید کامل (فاکتور + اقلام + پرداخت + افزایش موجودی + میانگین موزون بهای مواد) — اتمیک
create or replace function public.create_purchase(
  p_supplier_id uuid,
  p_purchase_date date,
  p_invoice_no text,
  p_note text,
  p_items jsonb,
  p_shipping_amount numeric default 0,
  p_discount_amount numeric default 0,
  p_payment_method_id uuid default null,
  p_paid_amount numeric default 0,
  p_payment_note text default null,
  p_created_by uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_purchase_id uuid;
  v_creator uuid;
  v_item jsonb;
  v_ing record;
  v_ing_id uuid;
  v_ingredient_name text;
  v_quantity numeric;
  v_unit_price numeric;
  v_pack_size_id uuid;
  v_package_count integer;
  v_expiry date;
  v_line_total numeric;
  v_total numeric := 0;
  v_old_qty numeric;
  v_new_avg numeric;
  v_shipping numeric := greatest(coalesce(p_shipping_amount, 0), 0);
  v_discount numeric := greatest(coalesce(p_discount_amount, 0), 0);
  v_paid numeric := greatest(coalesce(p_paid_amount, 0), 0);
  v_grand numeric;
  v_method uuid := p_payment_method_id;
begin
  if not (public.is_admin() or public.is_staff()) then
    raise exception 'forbidden';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'فاکتور خرید باید حداقل یک قلم داشته باشد';
  end if;

  v_creator := case when public.is_admin() and p_created_by is not null then p_created_by else auth.uid() end;
  if not exists (select 1 from public.profiles p where p.id = v_creator and p.is_active) then
    raise exception 'کاربر ثبت‌کننده معتبر نیست';
  end if;

  if p_supplier_id is not null and not exists (
    select 1 from public.suppliers s where s.id = p_supplier_id and (s.is_active or public.is_admin())
  ) then
    raise exception 'تأمین‌کننده معتبر نیست';
  end if;

  if v_method is not null and not exists (
    select 1 from public.payment_methods m where m.id = v_method and (m.is_active or public.is_admin())
  ) then
    raise exception 'روش پرداخت معتبر نیست';
  end if;
  if v_paid > 0 and v_method is null then
    raise exception 'برای پرداخت، روش پرداخت را انتخاب کنید';
  end if;

  insert into public.purchases (
    supplier_id, purchase_date, invoice_no, total_amount, shipping_amount, discount_amount,
    payment_method_id, paid_amount, payment_note, created_by, note
  ) values (
    p_supplier_id, coalesce(p_purchase_date, current_date), nullif(trim(coalesce(p_invoice_no, '')), ''),
    0, v_shipping, v_discount, v_method, v_paid, nullif(trim(coalesce(p_payment_note, '')), ''),
    v_creator, nullif(trim(coalesce(p_note, '')), '')
  )
  returning id into v_purchase_id;

  for v_item in select elem from jsonb_array_elements(p_items) as t(elem)
  loop
    v_ing_id := nullif(v_item ->> 'ingredient_id', '')::uuid;
    v_quantity := round(coalesce((v_item ->> 'quantity')::numeric, 0), 3);
    v_unit_price := round(coalesce((v_item ->> 'unit_price')::numeric, 0), 4);
    v_pack_size_id := nullif(v_item ->> 'pack_size_id', '')::uuid;
    v_package_count := greatest(coalesce((v_item ->> 'package_count')::integer, 1), 1);
    v_expiry := nullif(v_item ->> 'expiry_date', '')::date;

    if v_ing_id is null or v_quantity <= 0 then
      raise exception 'قلم خرید نامعتبر است';
    end if;
    if v_unit_price < 0 then
      raise exception 'قیمت واحد نامعتبر است';
    end if;

    select id, name, unit, average_cost, is_active into v_ing
    from public.ingredients where id = v_ing_id for update;
    if not found then
      raise exception 'ماده اولیه یافت نشد';
    end if;
    v_ingredient_name := v_ing.name;

    if v_pack_size_id is not null and not exists (
      select 1 from public.ingredient_pack_sizes ips
      where ips.id = v_pack_size_id and ips.ingredient_id = v_ing_id
    ) then
      raise exception 'اندازه بسته‌بندی برای این ماده تعریف نشده است';
    end if;

    v_line_total := round(v_quantity * v_unit_price, 2);
    v_total := v_total + v_line_total;

    select coalesce(sum(quantity), 0) into v_old_qty
    from public.inventory_items where ingredient_id = v_ing_id;

    v_new_avg := case
      when (v_old_qty + v_quantity) > 0
        then ((v_old_qty * coalesce(v_ing.average_cost, 0)) + (v_quantity * v_unit_price)) / (v_old_qty + v_quantity)
      else v_unit_price
    end;

    update public.ingredients
    set average_cost = round(v_new_avg, 4)
    where id = v_ing_id;

    insert into public.purchase_items (
      purchase_id, ingredient_id, quantity, unit, unit_price, pack_size_id, total_price
    ) values (
      v_purchase_id, v_ing_id, v_quantity, v_ing.unit, v_unit_price, v_pack_size_id, v_line_total
    );

    perform public._add_stock(
      v_ing_id, v_quantity, v_unit_price, 'purchase', 'purchase', v_purchase_id,
      'خرید از فاکتور ' || coalesce(nullif(trim(coalesce(p_invoice_no, '')), ''), v_purchase_id::text),
      'sealed', v_package_count, v_pack_size_id, v_expiry
    );
  end loop;

  update public.purchases set total_amount = round(v_total, 2) where id = v_purchase_id;
  select grand_total into v_grand from public.purchases where id = v_purchase_id;

  if v_paid > v_grand + 0.001 then
    raise exception 'مبلغ پرداختی بیشتر از مبلغ نهایی فاکتور است';
  end if;
  if v_paid > 0 then
    update public.purchases set paid_at = now() where id = v_purchase_id;
  end if;

  perform public._recalc_product_costs_internal();

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, after)
  values (
    auth.uid(), 'create', 'purchase', v_purchase_id,
    jsonb_build_object('items', v_total, 'grand_total', v_grand, 'paid', v_paid, 'supplier_id', p_supplier_id)
  );

  return v_purchase_id;
end;
$$;

revoke all on function public.create_purchase(uuid, date, text, text, jsonb, numeric, numeric, uuid, numeric, text, uuid) from public, anon;
grant execute on function public.create_purchase(uuid, date, text, text, jsonb, numeric, numeric, uuid, numeric, text, uuid) to authenticated, service_role;

-- ثبت ضایعات (فقط مدیر) با کسر خودکار موجودی
create or replace function public.record_waste(
  p_ingredient_id uuid,
  p_category text,
  p_quantity numeric,
  p_reason text,
  p_occurred_at timestamptz default now()
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_ing record;
begin
  if auth.uid() is not null and not public.is_admin() then
    raise exception 'forbidden';
  end if;
  if p_category not in ('mistake', 'spoiled', 'expired', 'spilled', 'staff', 'testing', 'other') then
    raise exception 'دسته ضایعات نامعتبر است';
  end if;
  if coalesce(p_quantity, 0) <= 0 then
    raise exception 'مقدار ضایعات باید بیشتر از صفر باشد';
  end if;
  if coalesce(trim(p_reason), '') = '' then
    raise exception 'دلیل ثبت ضایعات الزامی است';
  end if;

  select id, name, average_cost into v_ing from public.ingredients where id = p_ingredient_id;
  if not found then
    raise exception 'ماده اولیه یافت نشد';
  end if;

  insert into public.waste_records (ingredient_id, category, quantity, unit_cost, reason, recorded_by, occurred_at)
  values (p_ingredient_id, p_category, round(p_quantity, 3), coalesce(v_ing.average_cost, 0), trim(p_reason), auth.uid(), coalesce(p_occurred_at, now()))
  returning id into v_id;

  perform public._consume_stock(p_ingredient_id, round(p_quantity, 3), 'waste', 'waste', v_id, 'ضایعات: ' || trim(p_reason));

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, after)
  values (auth.uid(), 'create', 'waste', v_id, jsonb_build_object('ingredient', v_ing.name, 'quantity', p_quantity, 'category', p_category));

  return v_id;
end;
$$;

revoke all on function public.record_waste(uuid, text, numeric, text, timestamptz) from public, anon;
grant execute on function public.record_waste(uuid, text, numeric, text, timestamptz) to authenticated, service_role;

-- اصلاح موجودی (فقط مدیر): delta مثبت = افزودن، منفی = کسر
create or replace function public.adjust_inventory(
  p_ingredient_id uuid,
  p_delta numeric,
  p_reason text,
  p_packaging_type text default 'opened',
  p_unit_count integer default 1,
  p_pack_size_id uuid default null,
  p_expiry_date date default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ing record;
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
  select id, name, average_cost into v_ing from public.ingredients where id = p_ingredient_id;
  if not found then
    raise exception 'ماده اولیه یافت نشد';
  end if;

  if p_delta > 0 then
    perform public._add_stock(
      p_ingredient_id, p_delta, coalesce(v_ing.average_cost, 0), 'adjustment', 'manual', null,
      trim(p_reason), case when p_packaging_type = 'sealed' then 'sealed' else 'opened' end,
      coalesce(p_unit_count, 1), p_pack_size_id, p_expiry_date
    );
  else
    perform public._consume_stock(p_ingredient_id, -p_delta, 'adjustment', 'manual', null, trim(p_reason));
  end if;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, after)
  values (auth.uid(), 'adjust', 'inventory', p_ingredient_id, jsonb_build_object('ingredient', v_ing.name, 'delta', p_delta, 'reason', p_reason));
end;
$$;

revoke all on function public.adjust_inventory(uuid, numeric, text, text, integer, uuid, date) from public, anon;
grant execute on function public.adjust_inventory(uuid, numeric, text, text, integer, uuid, date) to authenticated, service_role;

-- ============================================================================
-- ۶) ارتقای نقش‌های جدول waste_records برای دسته testing
-- ============================================================================

alter table public.waste_records drop constraint if exists waste_records_category_check;
alter table public.waste_records
  add constraint waste_records_category_check
  check (category in ('mistake', 'spoiled', 'expired', 'spilled', 'staff', 'testing', 'other'));
