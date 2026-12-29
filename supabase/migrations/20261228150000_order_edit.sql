-- ============================================================================
-- تاک‌یارد — تاریخ سفارش + ویرایش/حذف سفارش ثبت‌شده (افزایشی/غیرمخرب)
--
--   ۱) create_order: پارامتر جدید p_placed_date برای ثبت سفارش با تاریخ دلخواه
--      (شمسی از کلاینت به کلید میلادی می‌آید؛ رأس روز به وقت تهران ذخیره می‌شود)
--   ۲) update_order_date: ویرایش تاریخ سفارش ثبت‌شده (فقط مدیر)
--   ۳) remove_order_item: حذف یک قلم از سفارش با برگرداندن موجودی همان قلم،
--      بازمحاسبه جمع/وضعیت و جلوگیری از پرداخت بیش از مبلغ جدید
--   ۴) delete_order: حذف کامل سفارش با برگرداندن موجودی (مگر لغو‌شده) و Audit کامل
--
-- نکات ایمنی:
--   * همه توابع «فقط مدیر» هستند؛ کارمند مانند قبل فقط لغو سفارش باز خودش را دارد.
--   * برگشت موجودی فقط برای سفارش غیرلغوشده انجام می‌شود (لغو قبلاً برگردانده).
--   * حذف قلم اگر تخفیف از جمع جدید بیشتر باشد متوقف می‌شود؛ مازاد پرداختی
--     (سفارش کامل پرداخت‌شده) به‌صورت خودکار از آخرین پرداخت‌ها کسر و در Audit
--     ثبت می‌شود تا حذف قلم روی سفارش پرداخت‌شده هم ممکن و اعداد سازگار باشد.
--   * تاریخ آینده ممنوع است و ثبت عادی (امروز) با ساعت واقعی انجام می‌شود
--     تا گزارش‌های ساعتی و روزانه بهم نریزد؛ ویرایش تاریخ هم ساعت اصلی را نگه می‌دارد.
--   * هیچ جدول یا ستونی حذف نمی‌شود؛ تابع قدیمی create_order فقط با نسخه
--     جدید (همان + یک پارامتر) جایگزین می‌شود (نسخه ۸ پارامتری قبلاً در
--     مهاجرت 20261217150000 حذف شده؛ پس فقط یک تابع باقی می‌ماند).
-- ============================================================================

-- ---------- ۱) create_order با پشتیبانی از تاریخ دلخواه ----------
drop function if exists public.create_order(text, text, text, numeric, text, jsonb, jsonb, uuid, uuid);

create or replace function public.create_order(
  p_type text,
  p_table_no text default null,
  p_note text default null,
  p_discount_amount numeric default 0,
  p_discount_reason text default null,
  p_items jsonb default '[]'::jsonb,
  p_payments jsonb default '[]'::jsonb,
  p_created_by uuid default null,
  p_client_token uuid default null,
  p_placed_date date default null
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
  v_discount numeric := coalesce(p_discount_amount, 0);
  v_option_id uuid;
  v_method uuid;
  v_amount numeric;
  v_status text;
  v_unit_price numeric;
  v_placed_at timestamptz;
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

  if v_discount < 0 then
    raise exception 'مبلغ تخفیف نامعتبر است';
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

  -- تاریخ سفارش:
  --   * تاریخ آینده مجاز نیست (سفارش پرداخت‌شده از گزارش امروز پنهان می‌شد)
  --   * امروز = لحظه واقعی ثبت (ساعت و نمودار «ساعت‌های شلوغ» درست می‌ماند)
  --   * تاریخ گذشته = رأس همان روز به وقت تهران (برای اصلاح سفارش‌های قدیمی)
  --   * بدون تاریخ = اکنون (رفتار قبلی حفظ می‌شود)
  if p_placed_date is not null and p_placed_date > (now() at time zone 'Asia/Tehran')::date then
    raise exception 'تاریخ سفارش نمی‌تواند برای آینده باشد';
  end if;
  v_placed_at := case
    when p_placed_date is null then now()
    when p_placed_date = (now() at time zone 'Asia/Tehran')::date then now()
    else (p_placed_date::timestamp + time '12:00') at time zone 'Asia/Tehran'
  end;

  v_order_no := 'ORD-' || to_char(now() at time zone 'Asia/Tehran', 'YYMMDD-HH24MISS') || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 4);

  begin
    insert into public.orders (order_no, type, table_no, status, created_by, note, subtotal, discount_amount, discount_reason, placed_at, client_token)
    values (
      v_order_no, p_type, nullif(trim(coalesce(p_table_no, '')), ''), 'open', v_creator,
      nullif(trim(coalesce(p_note, '')), ''), 0, v_discount,
      nullif(trim(coalesce(p_discount_reason, '')), ''), v_placed_at, p_client_token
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

  v_subtotal := round(v_subtotal, 2);
  if v_discount > v_subtotal + 0.001 then
    raise exception 'مبلغ تخفیف بیشتر از جمع سفارش است';
  end if;
  v_discount := least(round(v_discount, 2), v_subtotal);

  update public.orders
  set subtotal = v_subtotal, discount_amount = v_discount
  where id = v_order_id;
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
  set status = v_status, paid_at = case when v_status = 'paid' then v_placed_at else null end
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
    jsonb_build_object('order_no', v_order_no, 'total', v_total, 'paid', v_paid, 'discount', v_discount, 'status', v_status, 'placed_at', v_placed_at)
  );

  return v_order_id;
end;
$$;

revoke all on function public.create_order(text, text, text, numeric, text, jsonb, jsonb, uuid, uuid, date) from public, anon;
grant execute on function public.create_order(text, text, text, numeric, text, jsonb, jsonb, uuid, uuid, date) to authenticated, service_role;

-- ---------- ۲) ویرایش تاریخ سفارش ثبت‌شده (فقط مدیر) ----------
create or replace function public.update_order_date(
  p_order_id uuid,
  p_date date
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order record;
  v_new timestamptz;
begin
  if not public.is_admin() then
    raise exception 'forbidden';
  end if;
  if p_date is null then
    raise exception 'تاریخ سفارش نامعتبر است';
  end if;
  if p_date > (now() at time zone 'Asia/Tehran')::date then
    raise exception 'تاریخ سفارش نمی‌تواند برای آینده باشد';
  end if;

  select id, status, order_no, placed_at into v_order
  from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'سفارش یافت نشد';
  end if;
  if v_order.status = 'cancelled' then
    raise exception 'سفارش لغو‌شده قابل ویرایش نیست';
  end if;

  -- ساعت و دقیقه واقعی سفارش روی تاریخ جدید حفظ می‌شود تا گزارش ساعتی بهم نریزد
  v_new := (p_date::timestamp + (v_order.placed_at at time zone 'Asia/Tehran')::time) at time zone 'Asia/Tehran';
  update public.orders set placed_at = v_new where id = p_order_id;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, before, after)
  values (
    auth.uid(), 'update', 'order', p_order_id,
    jsonb_build_object('placed_at', v_order.placed_at, 'order_no', v_order.order_no),
    jsonb_build_object('placed_at', v_new, 'reason', 'ویرایش تاریخ سفارش')
  );
end;
$$;

revoke all on function public.update_order_date(uuid, date) from public, anon;
grant execute on function public.update_order_date(uuid, date) to authenticated, service_role;

-- ---------- ۳) حذف یک قلم از سفارش (فقط مدیر) ----------
create or replace function public.remove_order_item(
  p_order_id uuid,
  p_item_id uuid,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order record;
  v_item record;
  v_req record;
  v_subtotal numeric;
  v_paid numeric;
  v_paid_before numeric;
  v_total numeric;
  v_excess numeric;
  v_pay record;
  v_new_status text;
begin
  if not public.is_admin() then
    raise exception 'forbidden';
  end if;
  if coalesce(trim(p_reason), '') = '' then
    raise exception 'دلیل حذف قلم الزامی است';
  end if;

  select id, status, order_no, subtotal, discount_amount into v_order
  from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'سفارش یافت نشد';
  end if;
  if v_order.status = 'cancelled' then
    raise exception 'سفارش لغو‌شده قابل ویرایش نیست';
  end if;

  select id, order_id, product_id, product_name, quantity, unit_price into v_item
  from public.order_items where id = p_item_id and order_id = p_order_id;
  if not found then
    raise exception 'قلم سفارش یافت نشد';
  end if;
  if (select count(*) from public.order_items where order_id = p_order_id) <= 1 then
    raise exception 'سفارش باید حداقل یک قلم داشته باشد؛ برای حذف کامل از «حذف سفارش» استفاده کنید';
  end if;

  -- برگشت موجودی همان قلم (مانند لغو سفارش؛ میانگین موزون تغییر نمی‌کند)
  for v_req in
    select ri.ingredient_id, sum(v_item.quantity * ri.quantity / greatest(coalesce(r.yield_quantity, 1), 0.0001)) as needed
    from public.recipes r
    join public.recipe_items ri on ri.recipe_id = r.id
    where r.product_id = v_item.product_id
    group by ri.ingredient_id
  loop
    perform public._add_stock(
      v_req.ingredient_id, round(v_req.needed, 3),
      (select average_cost from public.ingredients where id = v_req.ingredient_id),
      'return', 'order', p_order_id,
      'حذف قلم «' || v_item.product_name || '» — ' || trim(p_reason),
      'opened', 1, null, null
    );
  end loop;

  delete from public.order_items where id = p_item_id; -- افزودنی‌ها با cascade حذف می‌شوند

  select round(coalesce(sum(line_total), 0), 2) into v_subtotal
  from public.order_items where order_id = p_order_id;

  if v_order.discount_amount > v_subtotal + 0.001 then
    raise exception 'تخفیف فعلی از جمع جدید سفارش بیشتر است؛ ابتدا تخفیف را کم کنید';
  end if;

  update public.orders set subtotal = v_subtotal where id = p_order_id;
  select total into v_total from public.orders where id = p_order_id;
  select coalesce(sum(amount), 0) into v_paid
  from public.order_payments where order_id = p_order_id;
  v_paid_before := v_paid;

  -- اگر با حذف قلم، مبلغ پرداختی از مبلغ جدید بیشتر شد (سفارش کامل پرداخت‌شده)،
  -- مازاد از «آخرین» پرداخت‌ها کسر می‌شود تا اعداد مالی سازگار بمانند و حذف قلم
  -- روی سفارش پرداخت‌شده هم ممکن باشد. کل ماجرا در Audit ثبت می‌شود.
  v_excess := v_paid - v_total;
  if v_excess > 0.001 then
    for v_pay in
      select id, amount from public.order_payments
      where order_id = p_order_id
      order by created_at desc, id desc
    loop
      exit when v_excess <= 0.001;
      if v_pay.amount <= v_excess + 0.001 then
        v_excess := v_excess - v_pay.amount;
        delete from public.order_payments where id = v_pay.id;
      else
        update public.order_payments
        set amount = round(v_pay.amount - v_excess, 2)
        where id = v_pay.id;
        v_excess := 0;
      end if;
    end loop;
    select coalesce(sum(amount), 0) into v_paid
    from public.order_payments where order_id = p_order_id;
  end if;

  v_new_status := case when v_paid >= v_total - 0.001 then 'paid' else 'open' end;
  update public.orders
  set status = v_new_status,
      paid_at = case when v_new_status = 'paid' then coalesce(paid_at, now()) else null end
  where id = p_order_id;

  if v_new_status <> v_order.status then
    insert into public.order_status_history (order_id, status, note, changed_by)
    values (p_order_id, v_new_status, 'حذف قلم: ' || trim(p_reason), auth.uid());
  end if;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, before, after)
  values (
    auth.uid(), 'update', 'order', p_order_id,
    jsonb_build_object(
      'item', jsonb_build_object('name', v_item.product_name, 'quantity', v_item.quantity, 'unit_price', v_item.unit_price),
      'subtotal', v_order.subtotal,
      'status', v_order.status,
      'paid', v_paid_before
    ),
    jsonb_build_object(
      'reason', trim(p_reason),
      'subtotal', v_subtotal,
      'status', v_new_status,
      'paid', v_paid
    )
  );
end;
$$;

revoke all on function public.remove_order_item(uuid, uuid, text) from public, anon;
grant execute on function public.remove_order_item(uuid, uuid, text) to authenticated, service_role;

-- ---------- ۴) حذف کامل سفارش (فقط مدیر) ----------
create or replace function public.delete_order(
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
  v_before jsonb;
begin
  if not public.is_admin() then
    raise exception 'forbidden';
  end if;
  if coalesce(trim(p_reason), '') = '' then
    raise exception 'دلیل حذف سفارش الزامی است';
  end if;

  select id, status, order_no, subtotal, discount_amount, total, placed_at, paid_at
  into v_order
  from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'سفارش یافت نشد';
  end if;

  -- اسنپ‌شات کامل برای Audit (شامل اقلام و پرداخت‌ها)
  select jsonb_build_object(
    'order_no', v_order.order_no,
    'status', v_order.status,
    'subtotal', v_order.subtotal,
    'discount', v_order.discount_amount,
    'total', v_order.total,
    'placed_at', v_order.placed_at,
    'paid_at', v_order.paid_at,
    'items', (
      select coalesce(jsonb_agg(jsonb_build_object('name', oi.product_name, 'quantity', oi.quantity, 'unit_price', oi.unit_price) order by oi.created_at), '[]'::jsonb)
      from public.order_items oi where oi.order_id = p_order_id
    ),
    'payments', (
      select coalesce(jsonb_agg(jsonb_build_object('method_id', op.method_id, 'amount', op.amount) order by op.created_at), '[]'::jsonb)
      from public.order_payments op where op.order_id = p_order_id
    )
  ) into v_before;

  -- برگرداندن موجودی (سفارش لغو‌شده قبلاً برگردانده؛ دوباره برنمی‌گردانیم)
  if v_order.status <> 'cancelled' then
    for v_req in
      select ri.ingredient_id, sum(oi.quantity * ri.quantity / greatest(coalesce(r.yield_quantity, 1), 0.0001)) as needed
      from public.order_items oi
      join public.recipes r on r.product_id = oi.product_id
      join public.recipe_items ri on ri.recipe_id = r.id
      where oi.order_id = p_order_id
      group by ri.ingredient_id
    loop
      perform public._add_stock(
        v_req.ingredient_id, round(v_req.needed, 3),
        (select average_cost from public.ingredients where id = v_req.ingredient_id),
        'return', 'order', p_order_id,
        'حذف سفارش ' || v_order.order_no || ' — ' || trim(p_reason),
        'opened', 1, null, null
      );
    end loop;
  end if;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, before, after)
  values (
    auth.uid(), 'delete', 'order', p_order_id,
    v_before,
    jsonb_build_object('reason', trim(p_reason))
  );

  -- حذف سفارش: اقلام، افزودنی‌ها، پرداخت‌ها، تاریخچه وضعیت و مالکیت توکن‌ها با cascade
  delete from public.orders where id = p_order_id;
end;
$$;

revoke all on function public.delete_order(uuid, text) from public, anon;
grant execute on function public.delete_order(uuid, text) to authenticated, service_role;
