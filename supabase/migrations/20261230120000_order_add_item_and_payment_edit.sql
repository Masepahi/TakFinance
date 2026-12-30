-- مهاجرت: افزودن قلم به سفارش ثبت‌شده + ویرایش پرداخت سفارش
-- بازخورد کاربر: در کارت «سفارش‌های اخیر» بتوان قلم اضافه/کم کرد و روش/مبلغ
-- پرداخت را اصلاح نمود. هر دو فقط برای مدیر و با همان الگوی RPC های امن
-- (security definer، بررسی is_admin، به‌روزرسانی وضعیت پرداخت، ثبت Audit).

-- ---------- ۱) افزودن قلم به سفارش (فقط مدیر) ----------
create or replace function public.add_order_item(
  p_order_id uuid,
  p_product_id uuid,
  p_quantity integer,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order record;
  v_prod record;
  v_req record;
  v_order_item_id uuid;
  v_order_no text;
  v_subtotal numeric;
  v_paid numeric;
  v_total numeric;
  v_new_status text;
begin
  if not public.is_admin() then
    raise exception 'forbidden';
  end if;
  if p_quantity is null or p_quantity <= 0 or p_quantity > 1000 then
    raise exception 'تعداد قلم نامعتبر است';
  end if;
  p_reason := coalesce(nullif(trim(p_reason), ''), 'افزودن قلم به سفارش');

  select id, status, order_no, subtotal, discount_amount into v_order
  from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'سفارش یافت نشد';
  end if;
  if v_order.status = 'cancelled' then
    raise exception 'سفارش لغو‌شده قابل ویرایش نیست';
  end if;
  v_order_no := v_order.order_no;

  select id, name, price, cost_cache into v_prod
  from public.products where id = p_product_id and deleted_at is null;
  if not found then
    raise exception 'محصول یافت نشد';
  end if;

  insert into public.order_items (order_id, product_id, product_name, quantity, unit_price, unit_cost, note)
  values (p_order_id, v_prod.id, v_prod.name, p_quantity, v_prod.price, coalesce(v_prod.cost_cache, 0), null)
  returning id into v_order_item_id;

  select round(coalesce(sum(line_total), 0), 2) into v_subtotal
  from public.order_items where order_id = p_order_id;
  if v_order.discount_amount > v_subtotal + 0.001 then
    raise exception 'تخفیف فعلی از جمع جدید سفارش بیشتر است؛ ابتدا تخفیف را کم کنید';
  end if;
  update public.orders set subtotal = v_subtotal where id = p_order_id;
  select total into v_total from public.orders where id = p_order_id;

  -- کسر موجودی موادِ قلم جدید (مثل ثبت سفارش)
  for v_req in
    select ri.ingredient_id, sum(p_quantity * ri.quantity / greatest(coalesce(r.yield_quantity, 1), 0.0001)) as needed
    from public.recipes r
    join public.recipe_items ri on ri.recipe_id = r.id
    where r.product_id = p_product_id
    group by ri.ingredient_id
  loop
    perform public._consume_stock(
      v_req.ingredient_id, round(v_req.needed, 3), 'usage', 'order', p_order_id,
      'مصرف افزودن قلم به سفارش ' || v_order_no
    );
  end loop;

  -- اگر جمع جدید از پرداختی‌ها بیشتر شد، سفارش به «باز» برمی‌گردد
  select coalesce(sum(amount), 0) into v_paid
  from public.order_payments where order_id = p_order_id;
  v_new_status := case when v_paid >= v_total - 0.001 then 'paid' else 'open' end;
  update public.orders
  set status = v_new_status,
      paid_at = case when v_new_status = 'paid' then coalesce(paid_at, now()) else null end
  where id = p_order_id;

  if v_new_status <> v_order.status then
    insert into public.order_status_history (order_id, status, note, changed_by)
    values (p_order_id, v_new_status, 'افزودن قلم: ' || trim(p_reason), auth.uid());
  end if;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, before, after)
  values (
    auth.uid(), 'update', 'order', p_order_id,
    jsonb_build_object('subtotal', v_order.subtotal, 'status', v_order.status, 'paid', v_paid),
    jsonb_build_object(
      'added', jsonb_build_object('product', v_prod.name, 'quantity', p_quantity, 'unit_price', v_prod.price),
      'reason', trim(p_reason), 'subtotal', v_subtotal, 'status', v_new_status
    )
  );
end;
$$;

revoke all on function public.add_order_item(uuid, uuid, integer, text) from public, anon;
grant execute on function public.add_order_item(uuid, uuid, integer, text) to authenticated, service_role;

-- ---------- ۲) ویرایش روش/مبلغ یک پرداخت ثبت‌شده (فقط مدیر) ----------
create or replace function public.update_order_payment(
  p_order_id uuid,
  p_payment_id uuid,
  p_method_id uuid,
  p_amount numeric,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order record;
  v_payment record;
  v_method_name text;
  v_paid numeric;
  v_paid_before numeric;
  v_total numeric;
  v_new_status text;
begin
  if not public.is_admin() then
    raise exception 'forbidden';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'مبلغ پرداخت نامعتبر است';
  end if;
  p_reason := coalesce(nullif(trim(p_reason), ''), 'ویرایش پرداخت');

  select id, status, order_no, total into v_order
  from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'سفارش یافت نشد';
  end if;
  if v_order.status = 'cancelled' then
    raise exception 'سفارش لغو‌شده قابل ویرایش نیست';
  end if;

  select id, method_id, amount into v_payment
  from public.order_payments where id = p_payment_id and order_id = p_order_id;
  if not found then
    raise exception 'پرداخت یافت نشد';
  end if;

  select name into v_method_name
  from public.payment_methods
  where id = p_method_id and (is_active or public.is_admin());
  if not found then
    raise exception 'روش پرداخت معتبر نیست';
  end if;

  update public.order_payments
  set method_id = p_method_id, amount = round(p_amount, 2)
  where id = p_payment_id;

  select coalesce(sum(amount), 0) into v_paid_before
  from public.order_payments where order_id = p_order_id;
  v_paid := v_paid_before;
  v_total := v_order.total;

  v_new_status := case when v_paid >= v_total - 0.001 then 'paid' else 'open' end;
  update public.orders
  set status = v_new_status,
      paid_at = case when v_new_status = 'paid' then coalesce(paid_at, now()) else null end
  where id = p_order_id;

  if v_new_status <> v_order.status then
    insert into public.order_status_history (order_id, status, note, changed_by)
    values (p_order_id, v_new_status, 'ویرایش پرداخت: ' || trim(p_reason), auth.uid());
  end if;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, before, after)
  values (
    auth.uid(), 'update', 'order_payment', p_payment_id,
    jsonb_build_object('order', p_order_id, 'method_id', v_payment.method_id, 'amount', v_payment.amount, 'status', v_order.status),
    jsonb_build_object('method_id', p_method_id, 'method_name', v_method_name, 'amount', round(p_amount, 2), 'reason', trim(p_reason), 'status', v_new_status, 'paid', v_paid)
  );
end;
$$;

revoke all on function public.update_order_payment(uuid, uuid, uuid, numeric, text) from public, anon;
grant execute on function public.update_order_payment(uuid, uuid, uuid, numeric, text) to authenticated, service_role;
