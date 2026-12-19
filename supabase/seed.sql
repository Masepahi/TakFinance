-- ============================================================================
-- تاک‌یارد — داده‌های مرجع برای محیط محلی (supabase db reset)
-- همین داده‌ها در انتهای مهاجرت اولیه هم به‌صورت idempotent درج می‌شوند تا روی
-- پروژه هاست‌شده هم بدون اجرای seed موجود باشند.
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
  ('سایر', 'other'),
  ('مواد اولیه', 'materials'),
  ('هزینه جاری', 'operating'),
  ('تبلیغات', 'ads'),
  ('لوازم مصرفی', 'supplies'),
  ('لوازم سرمایه‌ای', 'capital')
on conflict (code) do nothing;
