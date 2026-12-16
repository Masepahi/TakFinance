-- ============================================================================
-- تاک‌یارد — اصلاح idempotency پرداخت چندردیفی (پرداخت ترکیبی)
-- ----------------------------------------------------------------------------
-- مشکل: ایندکس UNIQUE روی order_payments.client_token مانع ثبت چند ردیف پرداخت
-- با یک توکن درخواست واحد (پرداخت ترکیبی) می‌شد.
--
-- راه‌حل:
--   ۱) ایندکس یکتا حذف و ایندکس غیریکتا ساخته می‌شود تا ردیف‌های یک درخواست
--      بتوانند همان توکن را داشته باشند (برای ردیابی).
--   ۲) جدول order_payment_requests با کلید اصلی client_token «مالکیت» هر درخواست
--      را به‌صورت اتمیک ثبت می‌کند؛ تکرار همان درخواست هیچ ردیف جدیدی نمی‌سازد.
--   ۳) تابع add_order_payment در یک تراکنش همه ردیف‌ها را ثبت می‌کند؛ هر خطا
--      (مبلغ نامعتبر، روش نامعتبر، جمع بیش از مبلغ سفارش و…) کل عملیات را
--      برمی‌گرداند (اتمیک).
-- غیرمخرب: هیچ داده‌ای حذف نمی‌شود؛ مهاجرت قبلی تغییر نمی‌کند.
-- ============================================================================

drop index if exists public.idx_order_payments_client_token;
create index if not exists idx_order_payments_client_token
  on public.order_payments (client_token);

create table if not exists public.order_payment_requests (
  client_token uuid primary key,
  order_id uuid not null references public.orders (id) on delete cascade,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.order_payment_requests enable row level security;

drop policy if exists "admin_all" on public.order_payment_requests;
create policy "admin_all" on public.order_payment_requests for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

grant select, insert, update, delete on public.order_payment_requests to authenticated, service_role;
grant select on public.order_payment_requests to anon;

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
  v_existing_order uuid;
  v_claimed uuid;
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

  -- اگر همین درخواست قبلاً با موفقیت ثبت شده باشد، هیچ کاری نمی‌کنیم
  if p_client_token is not null then
    select order_id into v_existing_order
    from public.order_payment_requests
    where client_token = p_client_token;
    if found then
      if v_existing_order <> p_order_id then
        raise exception 'کلید درخواست پرداخت متعلق به سفارش دیگری است';
      end if;
      return;
    end if;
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
  if p_payments is null or jsonb_typeof(p_payments) <> 'array' or jsonb_array_length(p_payments) = 0 then
    raise exception 'پرداختی وارد نشده است';
  end if;

  -- ثبت اتمیک مالکیت درخواست؛ در برخورد هم‌زمان با همان توکن، درخواست تکراری است
  if p_client_token is not null then
    insert into public.order_payment_requests (client_token, order_id, created_by)
    values (p_client_token, p_order_id, auth.uid())
    on conflict (client_token) do nothing
    returning client_token into v_claimed;

    if v_claimed is null then
      return;
    end if;
  end if;

  select coalesce(sum(amount), 0) into v_paid
  from public.order_payments where order_id = p_order_id;

  -- همه ردیف‌های پرداخت (نقدی/کارت/ترکیبی) در همین تراکنش درج می‌شوند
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

    insert into public.order_payments (order_id, method_id, amount, received_by, client_token)
    values (p_order_id, v_method, v_amount, auth.uid(), p_client_token);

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
