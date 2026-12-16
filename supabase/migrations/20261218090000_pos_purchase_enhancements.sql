-- ============================================================================
-- تاک‌یارد — بهبودهای POS، خرید و تسویه (افزایشی و غیرمخرب)
--   * دسته‌بندی مواد اولیه برای نمایش کلیکی اقلام خرید
--   * تابع بهینه «پرفروش‌ها» بر اساس سفارش‌های پرداخت‌شده و محصولات فعال
--   * اعتبارسنجی سخت‌گیرانه تخفیف در تابع create_order (عدم اعتماد به کلاینت)
-- هیچ داده‌ای حذف یا بازنویسی نمی‌شود و جدول/داده تأمین‌کنندگان دست‌نخورده می‌ماند.
-- ============================================================================

alter table public.ingredients
  add column if not exists category text not null default 'عمومی';

-- staff برای گروه‌بندی اقلام خرید در POS به ستون دسته‌بندی نیاز دارد (فقط ردیف‌های فعال طبق RLS)
grant select (category) on public.ingredients to authenticated;

-- دسته‌بندی اولیه مواد اولیه موجود (فقط ستون جدید؛ هیچ نام/قیمت/موجودی تغییر نمی‌کند)
update public.ingredients i
set category = v.category
from (values
  ('قهوه و نوشیدنی گرم', array[
    'دانه قهوه', 'قهوه', 'اسپرسو', 'قهوه ترک', 'نسکافه', 'ماچا', 'کاکائو', 'هات چاکلت'
  ]),
  ('چای و دمنوش', array[
    'چای سبز', 'چای سیاه', 'چای به', 'چای سیب', 'چای کوهی', 'بابونه', 'به لیمو', 'بهارنارنج',
    'بیدمشک', 'پنیرک', 'سنبل الطیب', 'گل گاو زبان', 'گل محمدی', 'شیرین بیان', 'عناب', 'آفرینش', 'نعنا'
  ]),
  ('سیروپ، شربت و عرقیات', array[
    'سیروپ بلوکارسائو', 'سیروپ چای', 'سیروپ رز', 'سیروپ ریحان', 'سیروپ شکلات', 'سیروپ فندق',
    'سیروپ کارامل', 'سیروپ گرانادین', 'سیمپل سیروپ', 'عرق بهارنارنج', 'عرق هل', 'گلاب'
  ]),
  ('نوشیدنی و آبمیوه', array[
    'آب آناناس', 'آب پرتقال', 'آب گازدار', 'اب آلورا', 'تخم شربتی', 'خاکشیر'
  ]),
  ('لبنیات', array[
    'شیر', 'شیر کم چرب', 'شیر کاکائو', 'خامه', 'پنیر خامه ای', 'پنیر پیتزا', 'پنیر گودا',
    'پنیر پارمیسان', 'ماست', 'کشک', 'کره', 'بستنی وانیلی', 'کرک'
  ]),
  ('میوه و سبزیجات', array[
    'اسفناج آماده', 'بادمجان', 'پرتقال', 'توت فرنگی', 'خیار', 'خیارشور', 'سیب زمینی',
    'سیب منجمد', 'سیر', 'شوید و گشنیز', 'فلفل دلمه', 'قارچ', 'کاهو', 'گوجه فرنگی',
    'گوجه گیلاسی', 'لوبیا سبز', 'لیمو', 'ملون', 'موز', 'نعنا تازه', 'هلو', 'هندوانه', 'هویج',
    'پیاز', 'پیاز سرخ شده', 'پیاز و جعفری'
  ]),
  ('گوشت و پروتئین', array[
    'برگر', 'تخم مرغ', 'ژامبون', 'سوسیس', 'فیله مرغ مرینت شده', 'گوشت چرخ کرده'
  ]),
  ('نان و غلات', array[
    'پنه', 'خمیر یوفکا', 'رشته', 'لازانیا', 'نان خشک', 'نان سزار', 'نان باگت', 'نان تافتون',
    'نان لواش', 'نان همبرگر'
  ]),
  ('مواد شیرینی‌پزی', array[
    'آرد', 'آرد برنج', 'اورئو', 'باقلوا ترکی', 'بیکینگ پودر', 'پتی بور', 'پودر قند',
    'جوش شیرین', 'شکر', 'شکر قهوه ای', 'شکلات سکه ای', 'شکلات فندق', 'عسل',
    'کره بادام زمینی', 'کره پسته', 'کره فندق', 'کره لوتوس', 'لوتوس', 'نشاسته ذرت',
    'وانیل', 'وایت چاکلت', 'ژلاتین'
  ]),
  ('خشکبار و حبوبات', array[
    'ارده', 'بادام زمینی', 'خرما', 'عدس', 'فندق', 'کشمش', 'کشمش پلویی', 'کشمش سبز',
    'کنجد', 'لوبیا چیتی', 'مغز گردو', 'نخود'
  ]),
  ('سس، رب و کنسرو', array[
    'پوره گوجه', 'سس بشامل', 'سس تاباسکو', 'سس چیلی تای', 'سس رب انار', 'سس سزار',
    'سس سویا', 'سس شکلات', 'سس کارامل', 'سس کچاپ', 'زیتون', 'کنسرو لوبیا'
  ]),
  ('روغن، ادویه و چاشنی', array[
    'چاشنی', 'پودر دارچین', 'چوب دارچین', 'رازیانه', 'روغن', 'زعفران', 'زنجبیل',
    'بادیان ستاره ای', 'لیمو خشک', 'ماسالا', 'میخک', 'نمک', 'آبلیمو'
  ]),
  ('گارنیش و متفرقه', array[
    'گارنیش دمنوش', 'گارنیش سرد', 'گارنیش غذا', 'گارنیش گرم'
  ])
) as v(category, names)
where i.name = any(v.names)
  and i.category = 'عمومی';

-- پرفروش‌ترین محصولات: فقط سفارش‌های پرداخت‌شده (open/cancelled لحاظ نمی‌شوند)،
-- محصولات فعال و حذف‌نشده؛ خروجی فقط شناسه/نام/تعداد فروش است (بدون اطلاعات مالی).
create or replace function public.get_top_selling_products(p_limit integer default 8)
returns table (product_id uuid, name text, quantity bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (public.is_admin() or public.is_staff()) then
    raise exception 'forbidden';
  end if;

  return query
  select
    p.id as product_id,
    p.name,
    sum(oi.quantity)::bigint as quantity
  from public.orders o
  join public.order_items oi on oi.order_id = o.id
  join public.products p on p.id = oi.product_id
  where o.status = 'paid'
    and p.is_active
    and p.deleted_at is null
  group by p.id, p.name
  order by sum(oi.quantity) desc, p.name asc
  limit greatest(least(coalesce(p_limit, 8), 20), 1);
end;
$$;

revoke all on function public.get_top_selling_products(integer) from public, anon;
grant execute on function public.get_top_selling_products(integer) to authenticated, service_role;

-- ============================================================================
-- create_order — نسخه سخت‌گیرانه‌تر برای تخفیف (همان امضا و رفتار قبلی)
--   * تخفیف منفی رد می‌شود.
--   * تخفیف بیشتر از جمع اقلام در سطح پایگاه داده رد می‌شود (مبلغ نهایی هرگز منفی نمی‌شود).
--   * تخفیف تا ۲ رقم اعشار گرد و در orders.discount_amount ذخیره می‌شود؛ گزارش‌ها همان را می‌خوانند.
--   * ثبت‌کننده واقعی از auth.uid گرفته می‌شود (p_created_by فقط برای مدیر و در صورت ارسال).
-- ============================================================================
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
  v_discount numeric := coalesce(p_discount_amount, 0);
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
    jsonb_build_object('order_no', v_order_no, 'total', v_total, 'paid', v_paid, 'discount', v_discount, 'status', v_status)
  );

  return v_order_id;
end;
$$;

revoke all on function public.create_order(text, text, text, numeric, text, jsonb, jsonb, uuid, uuid) from public, anon;
grant execute on function public.create_order(text, text, text, numeric, text, jsonb, jsonb, uuid, uuid) to authenticated, service_role;
