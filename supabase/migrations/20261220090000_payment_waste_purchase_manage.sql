-- ============================================================================
-- تاک‌یارد — بازخورد تست Production: روش پرداخت «کارت به کارت»، ضایعات
-- محصولات فروشی، ویرایش/حذف خرید (افزایشی و غیرمخرب)
--   * افزودن روش پرداخت «کارت به کارت» + ترتیب: کارت‌خوان، نقدی، کارت به کارت، سایر
--   * ستون product_id برای waste_records (ثبت ضایعات محصولات فروشی)
--     بدون حذف هیچ داده؛ ingredient_id فقط NOT NULL بودنش برداشته می‌شود
--   * توابع ویرایش مشخصات فاکتور خرید و حذف کامل خرید (فقط مدیر، با Audit)
-- ============================================================================

-- ---------- ۱) روش‌های پرداخت: کارت به کارت + ترتیب کارتخوان اول ----------
insert into public.payment_methods (name, code, sort_order)
values ('کارت به کارت', 'bank_transfer', 3)
on conflict (code) do nothing;

update public.payment_methods set sort_order = 1 where code = 'card';
update public.payment_methods set sort_order = 2 where code = 'cash';
update public.payment_methods set sort_order = 3 where code = 'bank_transfer';
update public.payment_methods set sort_order = 4 where code = 'other';

-- ---------- ۲) ضایعات محصولات فروشی ----------
alter table public.waste_records
  add column if not exists product_id uuid references public.products (id) on delete set null;

-- ثبت ضایعات یا ماده اولیه است یا محصول فروشی (هر دو با هم مجاز نیست)
alter table public.waste_records
  alter column ingredient_id drop not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'waste_records_target_check'
  ) then
    alter table public.waste_records
      add constraint waste_records_target_check
      check (ingredient_id is not null or product_id is not null);
  end if;
end $$;

create index if not exists idx_waste_records_product
  on public.waste_records (product_id);

-- ---------- ۳) ویرایش مشخصات فاکتور خرید (فقط مدیر) ----------
-- فقط مشخصات فاکتور (تاریخ، شماره، یادداشت، مبلغ پرداختی، روش) تغییر می‌کند؛
-- اقلام، موجودی و میانگین موزون دست‌نخورده می‌مانند.
create or replace function public.update_purchase_details(
  p_purchase_id uuid,
  p_purchase_date date default null,
  p_invoice_no text default null,
  p_note text default null,
  p_paid_amount numeric default null,
  p_payment_method_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_purchase record;
  v_paid numeric;
begin
  if not public.is_admin() then
    raise exception 'forbidden';
  end if;

  select id, purchase_date, invoice_no, note, paid_amount, payment_method_id, grand_total
  into v_purchase
  from public.purchases where id = p_purchase_id for update;
  if not found then
    raise exception 'خرید یافت نشد';
  end if;

  v_paid := coalesce(p_paid_amount, v_purchase.paid_amount);
  if v_paid < 0 then
    raise exception 'مبلغ پرداختی نامعتبر است';
  end if;
  if v_paid > 0 and p_payment_method_id is null and v_purchase.payment_method_id is null then
    raise exception 'برای پرداخت، روش پرداخت را انتخاب کنید';
  end if;
  if p_payment_method_id is not null and not exists (
    select 1 from public.payment_methods m
    where m.id = p_payment_method_id and (m.is_active or public.is_admin())
  ) then
    raise exception 'روش پرداخت معتبر نیست';
  end if;
  if v_paid > v_purchase.grand_total + 0.001 then
    raise exception 'مبلغ پرداختی بیشتر از مبلغ نهایی فاکتور است';
  end if;

  update public.purchases
  set purchase_date = coalesce(p_purchase_date, purchase_date),
      invoice_no = nullif(trim(coalesce(p_invoice_no, invoice_no)), ''),
      note = nullif(trim(coalesce(p_note, note)), ''),
      paid_amount = v_paid,
      payment_method_id = coalesce(p_payment_method_id, payment_method_id),
      paid_at = case when v_paid > 0 then coalesce(paid_at, now()) else null end
  where id = p_purchase_id;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, before, after)
  values (
    auth.uid(), 'update', 'purchase', p_purchase_id,
    jsonb_build_object(
      'purchase_date', v_purchase.purchase_date,
      'invoice_no', v_purchase.invoice_no,
      'note', v_purchase.note,
      'paid_amount', v_purchase.paid_amount,
      'payment_method_id', v_purchase.payment_method_id
    ),
    jsonb_build_object(
      'purchase_date', coalesce(p_purchase_date, v_purchase.purchase_date),
      'invoice_no', p_invoice_no,
      'note', p_note,
      'paid_amount', v_paid,
      'payment_method_id', coalesce(p_payment_method_id, v_purchase.payment_method_id)
    )
  );
end;
$$;

revoke all on function public.update_purchase_details(uuid, date, text, text, numeric, uuid) from public, anon;
grant execute on function public.update_purchase_details(uuid, date, text, text, numeric, uuid) to authenticated, service_role;

-- ---------- ۴) حذف کامل خرید با برگرداندن خودکار موجودی (فقط مدیر) ----------
-- برای هر قلم، باقیمانده‌ای که برنگشته از موجودی کسر و میانگین موزون مانند
-- «برگشت از خرید» اصلاح می‌شود؛ سپس فاکتور حذف و کل ماجرا در Audit ثبت
-- می‌شود. اگر موجودی فعلی کافی نباشد با پیام واضح متوقف می‌شود.
create or replace function public.delete_purchase(
  p_purchase_id uuid,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_purchase record;
  v_item record;
  v_ing record;
  v_old_qty numeric;
  v_new_qty numeric;
  v_new_avg numeric;
  v_value numeric;
  v_remaining numeric;
  v_before jsonb;
begin
  if not public.is_admin() then
    raise exception 'forbidden';
  end if;
  if coalesce(trim(p_reason), '') = '' then
    raise exception 'دلیل حذف خرید الزامی است';
  end if;

  select id, purchase_date, invoice_no, grand_total, paid_amount
  into v_purchase
  from public.purchases where id = p_purchase_id for update;
  if not found then
    raise exception 'خرید یافت نشد';
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'ingredient_id', pi.ingredient_id,
        'name', i.name,
        'quantity', pi.quantity,
        'returned_quantity', pi.returned_quantity,
        'unit_price', pi.unit_price
      ) order by pi.created_at
    ),
    '[]'::jsonb
  )
  into v_before
  from public.purchase_items pi
  join public.ingredients i on i.id = pi.ingredient_id
  where pi.purchase_id = p_purchase_id;

  for v_item in
    select pi.ingredient_id, pi.quantity, pi.returned_quantity, pi.unit_price, i.name
    from public.purchase_items pi
    join public.ingredients i on i.id = pi.ingredient_id
    where pi.purchase_id = p_purchase_id
    order by pi.created_at
    for update of pi
  loop
    v_remaining := coalesce(v_item.quantity, 0) - coalesce(v_item.returned_quantity, 0);
    if v_remaining <= 0 then
      continue;
    end if;

    select id, name, average_cost into v_ing
    from public.ingredients where id = v_item.ingredient_id for update;
    if not found then
      raise exception 'ماده اولیه یافت نشد';
    end if;

    select coalesce(sum(quantity), 0) into v_old_qty
    from public.inventory_items where ingredient_id = v_item.ingredient_id;
    if v_old_qty < v_remaining then
      raise exception 'موجودی فعلی «%» برای حذف این خرید کافی نیست (باقیمانده خرید %، موجود فعلی %)',
        v_item.name, v_remaining, v_old_qty;
    end if;

    perform public._consume_stock(
      v_item.ingredient_id, round(v_remaining, 3), 'adjustment', 'purchase', p_purchase_id,
      'حذف خرید: ' || trim(p_reason)
    );

    v_new_qty := v_old_qty - v_remaining;
    v_new_avg := v_ing.average_cost;
    if v_new_qty > 0 then
      v_value := v_old_qty * coalesce(v_ing.average_cost, 0) - v_remaining * coalesce(v_item.unit_price, 0);
      v_new_avg := round(greatest(v_value, 0) / v_new_qty, 4);
    end if;
    update public.ingredients set average_cost = v_new_avg where id = v_item.ingredient_id;
  end loop;

  delete from public.purchases where id = p_purchase_id;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, before, after)
  values (
    auth.uid(), 'delete', 'purchase', p_purchase_id,
    v_before,
    jsonb_build_object(
      'reason', trim(p_reason),
      'purchase_date', v_purchase.purchase_date,
      'invoice_no', v_purchase.invoice_no,
      'grand_total', v_purchase.grand_total,
      'paid_amount', v_purchase.paid_amount
    )
  );

  perform public._recalc_product_costs_internal(
    'حذف خرید — ' || coalesce(nullif(v_purchase.invoice_no, ''), v_purchase.purchase_date::text)
  );
end;
$$;

revoke all on function public.delete_purchase(uuid, text) from public, anon;
grant execute on function public.delete_purchase(uuid, text) to authenticated, service_role;
