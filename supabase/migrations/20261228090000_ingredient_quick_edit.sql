-- ============================================================================
-- تاک‌یارد — ویرایش سریع مشخصات ماده اولیه از داخل فرم خرید (افزایشی/غیرمخرب)
--
-- چرا RPC: هم مدیر و هم کارمند حق خرید دارند و باید بتوانند قلمی را که با
-- «افزودن قلم جدید» ساخته‌اند اصلاح کنند؛ RLS عمومی روی ingredients فقط
-- select برای کارمند دارد. اعتبارسنجی‌ها و جلوگیری از نام تکراری و
-- محدودیت تغییر واحد پایه همه در پایگاه داده قفل است.
--
-- محدودیت تغییر «واحد پایه»: فقط وقتی مجاز است که هنوز موجودی انبار
-- (خرید/اصلاح) ثبت نشده و ماده در هیچ دستور پختی استفاده نشده باشد؛
-- چون تغییر واحد با داده موجود یا رسپی، معنای مقادیر قبلی را خراب می‌کند.
-- نام و دسته‌بندی همیشه قابل ویرایش‌اند.
-- ============================================================================

create or replace function public.quick_update_ingredient(
  p_id uuid,
  p_name text,
  p_category text default null,
  p_unit text default 'g'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
  v_ing record;
  v_old_qty numeric;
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

  select id, name, unit, category into v_ing
  from public.ingredients where id = p_id for update;
  if not found then
    raise exception 'ماده اولیه یافت نشد';
  end if;

  -- جلوگیری از نام تکراری (به‌جز خود همین ردیف)
  if exists (
    select 1 from public.ingredients i
    where lower(btrim(i.name)) = lower(v_name) and i.id <> p_id
  ) then
    raise exception 'ماده اولیه تکراری است';
  end if;

  -- تغییر واحد پایه فقط قبل از اولین موجودی و قبل از ورود به دستور پخت
  if p_unit <> v_ing.unit then
    select coalesce(sum(quantity), 0) into v_old_qty
    from public.inventory_items where ingredient_id = p_id;
    if v_old_qty > 0 then
      raise exception 'واحد پایه فقط قبل از اولین خرید قابل تغییر است (موجودی فعلی غیرصفر است)';
    end if;
    if exists (
      select 1 from public.recipe_items ri
      where ri.ingredient_id = p_id
    ) then
      raise exception 'این ماده در دستور پخت استفاده شده و واحد پایه آن قابل تغییر نیست';
    end if;
  end if;

  update public.ingredients
  set name = v_name,
      category = coalesce(nullif(btrim(coalesce(p_category, '')), ''), category, 'عمومی'),
      unit = p_unit
  where id = p_id;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, before, after)
  values (
    auth.uid(), 'update', 'ingredient', p_id,
    jsonb_build_object('name', v_ing.name, 'category', v_ing.category, 'unit', v_ing.unit),
    jsonb_build_object('name', v_name, 'category', p_category, 'unit', p_unit)
  );

  return p_id;
end;
$$;

revoke all on function public.quick_update_ingredient(uuid, text, text, text) from public, anon;
grant execute on function public.quick_update_ingredient(uuid, text, text, text) to authenticated, service_role;
