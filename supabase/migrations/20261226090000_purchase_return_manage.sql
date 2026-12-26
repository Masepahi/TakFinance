-- ============================================================================
-- تاک‌یارد — اصلاح/لغو برگشت از خرید (افزایشی و غیرمخرب)
--
-- برگشت خرید در سیستم ما در ردیف خرید (purchase_items.returned_quantity)
-- انباشته می‌شود؛ برای اصلاح اشتباهِ برگشت، این تابع «معکوسِ» دقیق
-- return_purchase_item را انجام می‌دهد:
--   * کسری برگشت‌شده دوباره به موجودی اضافه می‌شود (_add_stock)
--   * میانگین موزون بهای ماده با همان فرمول معکوس اصلاح می‌شود
--   * مبلغ فاکتور خرید (total_amount) به همان نسبت برمی‌گردد
--   * برگشت ثبت‌شده کم می‌شود و کل ماجرا در Audit ثبت می‌شود
-- هیچ داده یا جدولی حذف/بازنویسی نمی‌شود.
-- ============================================================================

create or replace function public.reverse_purchase_return(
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
  v_value numeric;
begin
  if not public.is_admin() then
    raise exception 'forbidden';
  end if;
  if coalesce(p_quantity, 0) <= 0 then
    raise exception 'مقدار انصراف برگشت نامعتبر است';
  end if;
  if coalesce(trim(p_reason), '') = '' then
    raise exception 'دلیل انصراف برگشت الزامی است';
  end if;

  select pi.id, pi.purchase_id, pi.ingredient_id, pi.quantity, pi.unit_price, pi.returned_quantity
  into v_item
  from public.purchase_items pi
  where pi.id = p_purchase_item_id
  for update;
  if not found then
    raise exception 'قلم خرید یافت نشد';
  end if;
  if p_quantity > coalesce(v_item.returned_quantity, 0) + 0.0001 then
    raise exception 'مقدار انصراف بیشتر از برگشت ثبت‌شده است';
  end if;

  select id, name, average_cost into v_ing
  from public.ingredients where id = v_item.ingredient_id for update;
  if not found then
    raise exception 'ماده اولیه یافت نشد';
  end if;

  select coalesce(sum(quantity), 0) into v_old_qty
  from public.inventory_items where ingredient_id = v_item.ingredient_id;

  -- ۱) برگرداندن کالا به موجودی انبار
  perform public._add_stock(
    v_item.ingredient_id, round(p_quantity, 3), coalesce(v_ing.average_cost, 0),
    'adjustment', 'purchase', v_item.purchase_id,
    'انصراف برگشت: ' || trim(p_reason)
  );

  -- ۲) اصلاح میانگین موزون (معکوس فرمول برگشت از خرید)
  v_new_qty := v_old_qty + p_quantity;
  v_new_avg := v_ing.average_cost;
  if v_new_qty > 0 then
    v_value := v_old_qty * coalesce(v_ing.average_cost, 0) + p_quantity * coalesce(v_item.unit_price, 0);
    v_new_avg := round(greatest(v_value, 0) / v_new_qty, 4);
  end if;
  update public.ingredients set average_cost = v_new_avg where id = v_item.ingredient_id;

  -- ۳) کم کردن مقدار برگشت ثبت‌شده و بازگشت مبلغ به فاکتور خرید
  update public.purchase_items
  set returned_quantity = greatest(coalesce(returned_quantity, 0) - p_quantity, 0)
  where id = p_purchase_item_id;

  update public.purchases
  set total_amount = round(total_amount + round(p_quantity * coalesce(v_item.unit_price, 0), 2), 2)
  where id = v_item.purchase_id;

  -- ۴) ثبت ممیزی کامل
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, before, after)
  values (
    auth.uid(), 'return_reverse', 'purchase', v_item.purchase_id,
    jsonb_build_object(
      'ingredient_id', v_item.ingredient_id,
      'quantity', p_quantity,
      'returned_quantity', v_item.returned_quantity,
      'average_cost', v_ing.average_cost,
      'total_amount_before', (select total_amount from public.purchases where id = v_item.purchase_id)
    ),
    jsonb_build_object(
      'reason', trim(p_reason),
      'new_average_cost', v_new_avg,
      'returned_quantity_after', greatest(coalesce(v_item.returned_quantity, 0) - p_quantity, 0)
    )
  );

  -- ۵) بازمحاسبه بهای تمام‌شده محصولات
  perform public._recalc_product_costs_internal('انصراف برگشت — ' || v_ing.name);
end;
$$;

revoke all on function public.reverse_purchase_return(uuid, numeric, text) from public, anon;
grant execute on function public.reverse_purchase_return(uuid, numeric, text) to authenticated, service_role;
