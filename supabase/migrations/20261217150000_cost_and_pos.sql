-- ============================================================================
-- تاک‌یارد — بهبود بهای تمام‌شده و صندوق فروش (POS)
-- افزایشی و بدون آسیب به داده‌های تاریخی:
--   * بهای تمام‌شده نامشخص (NULL) برای محصولات بدون رسپی معتبر یا دارای ماده بدون قیمت
--   * ثبت تاریخچه تغییرات بهای تمام‌شده در audit_logs (قابل مشاهده در صفحه محصولات)
--   * برگشت از خرید (اصلاح فاکتور) با به‌روزرسانی میانگین موزون و بهای تمام‌شده
--   * جلوگیری از ثبت تکراری سفارش/پرداخت با کلید idempotency
--   * دسترسی حداقلی staff به دسته‌بندی فعال و category_id محصولات برای POS
-- ============================================================================

alter table public.products alter column cost_cache drop not null;
alter table public.products alter column cost_cache set default null;

alter table public.orders add column if not exists client_token uuid;
create unique index if not exists idx_orders_client_token on public.orders (client_token) where client_token is not null;

alter table public.order_payments add column if not exists client_token uuid;
create unique index if not exists idx_order_payments_client_token on public.order_payments (client_token) where client_token is not null;

alter table public.purchase_items add column if not exists returned_quantity numeric(14, 3) not null default 0;
alter table public.purchase_items drop constraint if exists purchase_items_returned_check;
alter table public.purchase_items add constraint purchase_items_returned_check check (returned_quantity >= 0 and returned_quantity <= quantity);

-- POS: دسته‌بندی فعال و category_id محصول برای staff
grant select (category_id) on public.products to authenticated;
create policy "staff_select_active_categories" on public.categories for select to authenticated
  using (public.is_staff() and is_active);

-- ----------------------------------------------------------------------------
-- محاسبه مجدد بهای تمام‌شده: NULL برای رسپی ناقص/ماده بدون قیمت + ثبت تاریخچه
-- ----------------------------------------------------------------------------
create or replace function public._recalc_product_costs_internal(p_reason text default 'به‌روزرسانی بهای تمام‌شده')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  v_count integer;
  v_sum numeric;
  v_unpriced boolean;
  v_cost numeric;
  v_margin numeric;
begin
  for r in
    select p.id, p.price, p.cost_cache, p.margin_cache, rc.id as recipe_id, rc.yield_quantity
    from public.products p
    left join public.recipes rc on rc.product_id = p.id
  loop
    v_cost := null;
    if r.recipe_id is not null then
      select exists (
        select 1 from public.recipe_items ri
        join public.ingredients i on i.id = ri.ingredient_id
        where ri.recipe_id = r.recipe_id and (i.average_cost is null or i.average_cost <= 0)
      ) into v_unpriced;

      select count(*), coalesce(sum(ri.quantity * i.average_cost), 0)
      into v_count, v_sum
      from public.recipe_items ri
      join public.ingredients i on i.id = ri.ingredient_id
      where ri.recipe_id = r.recipe_id;

      if v_count > 0 and not v_unpriced then
        v_cost := round(v_sum / greatest(coalesce(r.yield_quantity, 1), 0.0001), 2);
      end if;
    end if;

    v_margin := case
      when v_cost is not null and r.price > 0 then round(((r.price - v_cost) / r.price) * 100, 2)
      else null
    end;

    if r.cost_cache is distinct from v_cost or r.margin_cache is distinct from v_margin then
      update public.products set cost_cache = v_cost, margin_cache = v_margin where id = r.id;
      if p_reason is not null then
        insert into public.audit_logs (actor_id, action, entity_type, entity_id, before, after)
        values (
          auth.uid(), 'cost_update', 'product', r.id,
          jsonb_build_object('cost', r.cost_cache, 'margin', r.margin_cache),
          jsonb_build_object('cost', v_cost, 'margin', v_margin, 'reason', p_reason)
        );
      end if;
    end if;
  end loop;
end;
$$;

revoke all on function public._recalc_product_costs_internal(text) from public, anon, authenticated;
grant execute on function public._recalc_product_costs_internal(text) to service_role;

-- نسخه قدیمی بدون آرگومان حذف و نسخه سازگار ساخته می‌شود
drop function if exists public._recalc_product_costs_internal();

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
  perform public._recalc_product_costs_internal('محاسبه مجدد دستی');
end;
$$;

revoke all on function public.recalc_product_costs() from public, anon;
grant execute on function public.recalc_product_costs() to authenticated, service_role;

-- ----------------------------------------------------------------------------
-- ثبت سفارش با کلید idempotency (جلوگیری از ثبت تکراری با کلیک چندباره)
-- ----------------------------------------------------------------------------
drop function if exists public.create_order(text, text, text, numeric, text, jsonb, jsonb, uuid);

create or replace function public.create_order(
  p_type text,
  p_table_no text default null,
  p_note text default null,
  p_discount_amount numeric default 0,
  p_discount_reason text default null,
  p_items jsonb default '[]'::jsonb,
  p_payments jsonb default '[]'::jsonb,
  p_created_by uuid default null,
  p_client_token uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order_id uuid;
  v_existing uuid;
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

  if p_client_token is not null then
    select id into v_existing from public.orders where client_token = p_client_token;
    if found then
      return v_existing;
    end if;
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

  begin
    insert into public.orders (order_no, type, table_no, status, created_by, note, subtotal, discount_amount, discount_reason, placed_at, client_token)
    values (
      v_order_no, p_type, nullif(trim(coalesce(p_table_no, '')), ''), 'open', v_creator,
      nullif(trim(coalesce(p_note, '')), ''), 0, v_discount,
      nullif(trim(coalesce(p_discount_reason, '')), ''), now(), p_client_token
    )
    returning id into v_order_id;
  exception when unique_violation then
    if p_client_token is not null then
      select id into v_existing from public.orders where client_token = p_client_token;
      if found then
        return v_existing;
      end if;
    end if;
    raise;
  end;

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

  for v_req in
    select ri.ingredient_id, sum(oi.quantity * ri.quantity / greatest(coalesce(r.yield_quantity, 1), 0.0001)) as needed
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

revoke all on function public.create_order(text, text, text, numeric, text, jsonb, jsonb, uuid, uuid) from public, anon;
grant execute on function public.create_order(text, text, text, numeric, text, jsonb, jsonb, uuid, uuid) to authenticated, service_role;

-- ----------------------------------------------------------------------------
-- افزودن پرداخت با idempotency
-- ----------------------------------------------------------------------------
drop function if exists public.add_order_payment(uuid, jsonb);

create or replace function public.add_order_payment(
  p_order_id uuid,
  p_payments jsonb,
  p_client_token uuid default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order record;
  v_existing uuid;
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

  if p_client_token is not null and exists (
    select 1 from public.order_payments where client_token = p_client_token
  ) then
    return;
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
    begin
      insert into public.order_payments (order_id, method_id, amount, received_by, client_token)
      values (p_order_id, v_method, v_amount, auth.uid(), p_client_token);
    exception when unique_violation then
      return;
    end;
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

revoke all on function public.add_order_payment(uuid, jsonb, uuid) from public, anon;
grant execute on function public.add_order_payment(uuid, jsonb, uuid) to authenticated, service_role;

-- ----------------------------------------------------------------------------
-- برگشت از خرید (اصلاح فاکتور) — فقط مدیر، اتمیک
-- ----------------------------------------------------------------------------
create or replace function public.return_purchase_item(
  p_purchase_item_id uuid,
  p_quantity numeric,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item record;
  v_ing record;
  v_old_qty numeric;
  v_new_qty numeric;
  v_new_avg numeric;
  v_remaining numeric;
  v_value numeric;
  v_return_value numeric;
begin
  if not public.is_admin() then
    raise exception 'forbidden';
  end if;
  if coalesce(p_quantity, 0) <= 0 then
    raise exception 'مقدار برگشتی نامعتبر است';
  end if;
  if coalesce(trim(p_reason), '') = '' then
    raise exception 'دلیل برگشت از خرید الزامی است';
  end if;

  select pi.id, pi.purchase_id, pi.ingredient_id, pi.quantity, pi.unit_price, pi.returned_quantity
  into v_item
  from public.purchase_items pi where pi.id = p_purchase_item_id for update;
  if not found then
    raise exception 'قلم خرید یافت نشد';
  end if;
  if p_quantity > (v_item.quantity - v_item.returned_quantity) + 0.0001 then
    raise exception 'مقدار برگشتی بیشتر از مقدار قابل برگشت است';
  end if;

  select id, name, average_cost into v_ing from public.ingredients where id = v_item.ingredient_id for update;
  select coalesce(sum(quantity), 0) into v_old_qty from public.inventory_items where ingredient_id = v_item.ingredient_id;
  if v_old_qty < p_quantity then
    raise exception 'موجودی فعلی برای برگشت این مقدار کافی نیست';
  end if;

  perform public._consume_stock(
    v_item.ingredient_id, round(p_quantity, 3), 'adjustment', 'purchase', v_item.purchase_id,
    'برگشت از خرید: ' || trim(p_reason)
  );

  v_new_qty := v_old_qty - p_quantity;
  v_new_avg := v_ing.average_cost;
  if v_new_qty > 0 then
    v_value := v_old_qty * coalesce(v_ing.average_cost, 0) - p_quantity * coalesce(v_item.unit_price, 0);
    v_new_avg := round(greatest(v_value, 0) / v_new_qty, 4);
  end if;

  update public.ingredients set average_cost = v_new_avg where id = v_item.ingredient_id;
  update public.purchase_items set returned_quantity = returned_quantity + p_quantity where id = p_purchase_item_id;

  v_return_value := round(p_quantity * coalesce(v_item.unit_price, 0), 2);
  update public.purchases
  set total_amount = greatest(round(total_amount - v_return_value, 2), 0)
  where id = v_item.purchase_id;

  perform public._recalc_product_costs_internal('برگشت از خرید — ' || v_ing.name);

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, before, after)
  values (
    auth.uid(), 'return', 'purchase', v_item.purchase_id,
    jsonb_build_object('ingredient', v_ing.name, 'quantity', p_quantity, 'unit_price', v_item.unit_price, 'average_cost', v_ing.average_cost),
    jsonb_build_object('returned_quantity', p_quantity, 'new_average_cost', v_new_avg, 'reason', p_reason)
  );
end;
$$;

revoke all on function public.return_purchase_item(uuid, numeric, text) from public, anon;
grant execute on function public.return_purchase_item(uuid, numeric, text) to authenticated, service_role;
