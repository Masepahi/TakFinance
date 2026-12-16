# طرح‌ریزی پایگاه داده (DATABASE_SCHEMA)

> کافه تاک‌یارد — طراحی پایگاه داده Supabase (PostgreSQL)
> **وضعیت: در مرحله M1 پیاده‌سازی شد** — فایل مهاجرت
> `supabase/migrations/20261216190000_initial_schema.sql` در مخزن است و با
> `npx supabase db push` روی پروژه Supabase اعمال می‌شود. این سند با اسکریپت واقعی هم‌راستاست.
> همه جدول‌ها در همان ابتدا با Row Level Security (RLS) ساخته می‌شوند.

---

## ۱. قوانین کلی طراحی

1. **زمان:** همه ستون‌های زمانی `TIMESTAMPTZ` با میلادی/UTC ذخیره می‌شوند؛
   نمایش جلالی در لایه برنامه انجام می‌شود.
2. **ارز:** مبالغ به **تومان** با نوع `NUMERIC(14,2)` (بدون رند شدن خودکار).
3. **هر جدول:** ستون‌های `created_at` و در صورت نیاز `updated_at` با پیش‌فرض `now()`.
4. **شناسه‌ها:** `uuid` با پیش‌فرض `gen_random_uuid()` — قابل حدس نیست و در URL نشت نمی‌دهد.
5. **حذف منطقی:** جدول‌های مالی و تاریخی `deleted_at` دارند؛ جدول‌های تنظیمات حذف واقعی.
6. **اسنپ‌شات:** جدول‌هایی که «تاریخچه» می‌سازند (سفارش، ضایعات) نسخه‌ای از قیمت/بهای
   تمام‌شده را در لحظه رخداد ذخیره می‌کنند تا تغییرات بعدی تاریخچه را خراب نکند.
7. **RLS:** روی همه جدول‌ها فعال؛ بدون استثنا. سطح دسترسی از روی نقش خوانده می‌شود.

---

## ۲. نقش‌ها (M1 — مدل دو نقشی)

نقش هر کاربر در جدول `profiles` (متصل به `auth.users` شرکت Supabase) نگهداری می‌شود.
فقط دو نقش وجود دارد (مهاجرت `20261216200000_simplify_roles.sql`):

| نقش | کدها | دسترسی |
| --- | --- | --- |
| `admin` | مدیر | دسترسی کامل به همه بخش‌ها و همه عملیات پایگاه داده |
| `staff` | کارمند | فقط ثبت سفارش مشتری (اقلام و پرداخت‌ها) و ثبت خرید از تأمین‌کننده (اقلام و پرداخت)؛ به‌علاوه خواندن حداقلی محصول/تأمین‌کننده/ماده/واحد/روش پرداخت |

**قواعد staff (اعمال‌شده در RLS و سرور):**

- هیچ دسترسی‌ای به داشبورد، تحلیل‌ها، گزارش‌ها، سود و زیان، هزینه‌ها، انبار،
  دستور پخت، مدیریت محصولات/منو، تنظیمات، کاربران، پشتیبان‌گیری و تاریخچه ممیزی ندارد.
- فقط رکوردهای خودش را می‌بیند (`orders.created_by = auth.uid()`، `purchases.created_by = auth.uid()`).
- سفارش بازِ خودش را می‌تواند ویرایش کند؛ پس از پرداخت (`paid`) نه ویرایش و نه حذف.
- خریدهای ثبت‌شده قطعی‌اند: staff هیچ سیاست update/delete روی `purchases` و
  `purchase_items` ندارد. پرداخت‌ها فقط افزودنی‌اند.
- ستون‌های حساس با GRANT ستونی از نقش دیتابیس `authenticated` پنهان‌اند
  (`products.cost_cache/margin_cache`، `ingredients.average_cost`،
  `suppliers` تماس/آدرس، `order_items.unit_cost`). admin برای خواندن کامل این
  جدول‌ها از کلاینت service_role (فقط سرور) استفاده می‌کند.

**توابع کمکی SQL:** `current_app_role()`، `is_admin()` و `is_staff()` که نقش کاربر
جاری را از `profiles` می‌خوانند؛ همه سیاست‌های RLS از همین توابع استفاده می‌کنند.

---

## ۳. جدول‌ها

### ۳.۱ گروه تنظیمات و افراد

#### `profiles`
پروفایل کاربر — ۱:۱ با `auth.users`.

| ستون | نوع | توضیح |
| --- | --- | --- |
| id | uuid PK | همان `auth.users.id` |
| full_name | text | نام و نام خانوادگی |
| role | text | فقط `admin` / `staff` (پیش‌فرض: `staff`) |
| phone | text | شماره تماس (اختیاری) |
| is_active | boolean | فعال/غیرفعال بدون حذف |
| created_at | timestamptz | |

#### `settings`
تنظیمات کافه (یک ردیف).

| ستون | نوع | توضیح |
| --- | --- | --- |
| id | boolean PK | همیشه `true` — تضمین تک‌ردیفی بودن |
| cafe_name | text | نام کافه |
| currency | text | همیشه `IRT` (تومان) |
| timezone | text | پیش‌فرض `Asia/Tehran` |
| low_stock_alert | boolean | فعال بودن اعلان کمبود |
| extra | jsonb | تنظیمات آینده بدون تغییر اسکیما |

#### `payment_methods`
روش‌های پرداخت قابل پیکربندی (نقدی، کارت، کیف پول و…).

| ستون | نوع | توضیح |
| --- | --- | --- |
| id | uuid PK | |
| name | text | برچسب فارسی |
| code | text | کد یکتا (`cash`, `card`, ...) |
| is_active | boolean | |

### ۳.۲ گروه کالا و منو (M2)

#### `categories`
دسته‌بندی منو (نوشیدنی گرم، سرد، دسر، ...).

#### `products`
محصولات قابل فروش.

| ستون | نوع | توضیح |
| --- | --- | --- |
| id | uuid PK | |
| category_id | uuid FK | |
| name | text | نام فارسی |
| description | text | |
| price | NUMERIC(14,2) | قیمت فروش فعلی (تومان) |
| is_active | boolean | حذف از منو بدون حذف تاریخچه |
| cost_cache | NUMERIC(14,2) | بهای تمام‌شده محاسبه‌شده (کش) |
| margin_cache | NUMERIC(5,2) | درصد حاشیه سود (کش) |
| deleted_at | timestamptz | |

#### `product_price_history`
تاریخچه تغییر قیمت فروش (محصول، قیمت قبلی/جدید، تاریخ، کاربر، دلیل).

#### `ingredients`
مواد اولیه.

| ستون | نوع | توضیح |
| --- | --- | --- |
| id | uuid PK | |
| name | text | |
| unit | text | واحد پایه: `g` / `ml` / `unit` |
| low_stock_threshold | NUMERIC(14,3) | حد هشدار به واحد پایه |
| default_supplier_id | uuid FK | |
| average_cost | NUMERIC(14,4) | میانگین بهای واحد (تومان) |
| is_active | boolean | |

#### `ingredient_pack_sizes`
اندازه‌های بسته‌بندی یک ماده (مثلاً بسته ۱ کیلویی، قوطی ۲۵۰ گرمی):
`ingredient_id`, `label`, `base_quantity` (مقدار به واحد پایه), `purchase_price`.

#### `recipes` + `recipe_items`
دستور پخت هر محصول:
- `recipes`: `product_id` (یکتایی)، `yield_quantity`، `notes`
- `recipe_items`: `ingredient_id`، `quantity`، `is_optional` (افزودنی)،
  `substitute_of` (ماده جایگزین)

**محاسبه بهای تمام‌شده:** جمعِ (`quantity × average_cost` روی `recipe_items`)
+ هزینه ماده افزودنی؛ در `products.cost_cache` نگهداری و با تغییر قیمت خرید
در M3 به‌روزرسانی می‌شود.

#### `customization_groups` + `customization_options`
گروه‌های سفارشی‌سازی (شیر: کم/زیاد/بدون...) و گزینه‌های هر کدام با قیمت افزایشی.

### ۳.۳ گروه انبار و خرید (M3)

#### `inventory_items`
موجودی فیزیکی هر ماده — جدا از `ingredients` (چون چند ردیف بسته دارد).

| ستون | نوع | توضیح |
| --- | --- | --- |
| id | uuid PK | |
| ingredient_id | uuid FK | |
| packaging_type | text | `sealed` (بسته) / `opened` (باز) |
| quantity | NUMERIC(14,3) | به واحد پایه |
| unit_count | int | تعداد بسته/ظرف فیزیکی |
| pack_size_id | uuid FK | اندازه بسته (اختیاری) |
| expiry_date | date | تاریخ انقضا (اختیاری) |
| location | text | جایگاه (قفسه/یخچال) |

#### `inventory_movements`
تاریخچه کامل حرکت موجودی — **هر تغییری یک ردیف، هرگز حذف/ویرایش نمی‌شود**.

| ستون | نوع | توضیح |
| --- | --- | --- |
| id | uuid PK | |
| ingredient_id | uuid FK | |
| movement_type | text | `purchase` / `usage` / `waste` / `adjustment` / `return` |
| quantity | NUMERIC(14,3) | علامت‌دار: + ورود، − خروج |
| unit_cost | NUMERIC(14,4) | بهای واحد لحظه حرکت |
| reference_type | text | `purchase` / `order` / `waste` / `manual` |
| reference_id | uuid | شناسه سند مرجع |
| reason | text | دلیل (برای اصلاح دستی الزامی) |
| performed_by | uuid FK | کاربر انجام‌دهنده |
| created_at | timestamptz | |

**قانون:** جمع `quantity` هر `ingredient_id` در این جدول = موجودی فعلی.
هر موجودیِ «اضافه‌شده» باید یک حرکت هم داشته باشد.

#### `suppliers` + `purchases` + `purchase_items`

- `suppliers`: نام، تماس، آدرس، یادداشت، `is_active`
- `purchases`: `supplier_id`، `purchase_date`، `invoice_no`، `total_amount`،
  `created_by`، `note` + جزئیات پرداخت (از مهاجرت ساده‌سازی نقش‌ها):
  `payment_method_id`، `paid_amount`، `payment_note`، `paid_at`
- `purchase_items`: `purchase_id`، `ingredient_id`، `quantity`، `unit`،
  `unit_price`، `pack_size_id`، `total_price`

**اثر ثبت خرید:** ایجاد حرکت `purchase` در `inventory_movements` + به‌روزرسانی
`ingredients.average_cost` با روش **میانگین موزون**.

### ۳.۴ گروه سفارش (M4)

#### `orders`

| ستون | نوع | توضیح |
| --- | --- | --- |
| id | uuid PK | |
| order_no | text | شماره نمایشی روزانه (مثل `۱۴۰۵-۰۹-۲۵-۰۱۲`) |
| type | text | `dine_in` / `takeaway` |
| table_no | text | فقط حضوری |
| status | text | `open` / `paid` / `cancelled` |
| created_by | uuid FK | کاربر ثبت‌کننده سفارش (`auth.uid()`) |
| subtotal | NUMERIC(14,2) | جمع قبل از تخفیف |
| discount_amount | NUMERIC(14,2) | |
| discount_reason | text | |
| total | NUMERIC(14,2) | تولیدشده: `greatest(subtotal − discount_amount, 0)` |
| note | text | |
| placed_at | timestamptz | لحظه ثبت |
| paid_at | timestamptz | |

#### `order_items` — **اسنپ‌شات تاریخی**

| ستون | نوع | توضیح |
| --- | --- | --- |
| id | uuid PK | |
| order_id | uuid FK | |
| product_id | uuid FK | فقط برای پیوند آینده |
| product_name | text | ★ نسخه ثبت‌شده نام |
| quantity | int | |
| unit_price | NUMERIC(14,2) | ★ قیمت فروش لحظه ثبت |
| unit_cost | NUMERIC(14,2) | ★ بهای تمام‌شده لحظه ثبت |
| line_total | NUMERIC(14,2) | تولیدشده: `quantity × unit_price` |
| note | text | (بدون شیر، کم شکر...) |
| snapshot_at | timestamptz | |

**ستون‌های ★:** بعداً قیمت محصول عوض شود، سفارش‌های قبلی دست نمی‌خورند و
سود تاریخی درست می‌ماند.

#### `order_item_modifiers`
افزودنی‌های هر ردیف سفارش: `order_item_id`, `option_id`, `name`, `price_delta`.

#### `order_payments`
پرداخت چندگانه هر سفارش: `order_id`, `method_id`, `amount`, `paid_at`, `received_by`.
**قانون:** جمع `amount` = `orders.total` (در اعتبارسنجی سمت سرور و با قید SQL).

#### `order_status_history`
تاریخچه تغییر وضعیت/ویرایش/لغو: سند، کاربر، زمان، توضیح (میمیزی).

### ۳.۵ گروه ضایعات و هزینه‌ها (M5)

#### `waste_records`

| ستون | نوع | توضیح |
| --- | --- | --- |
| id | uuid PK | |
| ingredient_id | uuid FK | |
| category | text | `mistake` / `spoiled` / `expired` / `spilled` / `staff` / `other` |
| quantity | NUMERIC(14,3) | |
| unit_cost | NUMERIC(14,4) | بهای لحظه ثبت |
| estimated_cost | NUMERIC(14,2) | تولیدشده: `round(quantity × unit_cost, 2)` |
| reason | text | توضیح اجباری |
| recorded_by | uuid FK | |
| occurred_at | timestamptz | |
| recipe_reference | text | مقایسه با مصرف نظری (اختیاری) |

**اثر:** حرکت `waste` در `inventory_movements`.

#### `expense_categories` + `expenses`

- `expense_categories`: `rent` / `salary` / `utilities` / `internet` / `repair` / `other`
- `expenses`: `category_id`، `amount`، `incurred_date`، `is_recurring`،
  `recurrence` (`monthly`/`weekly`/`none`)، `description`، `receipt_url` (Storage)，
  `recorded_by`

**گزارش سود و زیان (M5/M6):**
```
فروش خالص      = جمع order_items (پرداخت‌شده) − تخفیف‌ها
بهای مواد      = جمع unit_cost × quantity (همان لحظه ثبت)
سود ناخالص     = فروش خالص − بهای مواد − ضایعات
سود خالص       = سود ناخالص − جمع expenses (ماه جاری)
```

### ۳.۶ گروه سیستم (M7)

#### `backups`
متادیتای پشتیبان‌ها: `created_at`، `file_path` (Storage)، `format` (`json`/`csv`)，
`size_bytes`، `row_counts` (jsonb)، `status` (`ok`/`corrupt`)، `created_by`.

#### `audit_logs`
تاریخچه ممیزی: `actor_id`، `action` (`create`/`update`/`delete`/`login`/`export`)，
`entity_type`، `entity_id`، `before` (jsonb)، `after` (jsonb)، `created_at`.
فقط درج می‌شود؛ هیچ‌کس (حتی admin) نمی‌تواند ویرایش کند.

---

## ۴. نمودار روابط (خلاصه)

```
auth.users ──1:1── profiles
providers? (suppliers) ──< purchases ──< purchase_items >── ingredients
ingredients ──< inventory_items
ingredients ──< inventory_movements
ingredients ──< waste_records
ingredients ──< recipe_items >── recipes ──1:1── products >── categories
products ──< product_price_history
products ──< order_items (با اسنپ‌شات) ──< order_item_modifiers
orders ──< order_items
orders ──< order_payments >── payment_methods
orders ──< order_status_history
expenses >── expense_categories
profiles ──< audit_logs
```

---

## ۵. سیاست‌های RLS (خلاصه طرح‌ریزی)

در مهاجرت دوم (`simplify_roles`)، همه سیاست‌های قدیمی حذف و سیاست‌های زیر ساخته شده‌اند:

| جدول | `admin` | `staff` |
| --- | --- | --- |
| `profiles` | کامل | فقط ردیف خودش (خواندن) |
| `settings` | کامل | — |
| `payment_methods` | کامل | خواندن روش‌های فعال |
| `categories`, `product_price_history` | کامل | — |
| `products`, `ingredients`, `suppliers`, `ingredient_pack_sizes` | کامل | خواندن ردیف‌های فعال، فقط ستون‌های حداقلی (نام/قیمت/واحد) |
| `customization_groups`, `customization_options` | کامل | خواندن موارد فعال محصولات فعال |
| `recipes`, `recipe_items`, `inventory_items`, `inventory_movements` | کامل | — |
| `orders` | کامل | خواندن سفارش‌های خودش؛ درج سفارش باز خودش؛ ویرایش فقط در حالت `open` → `open/paid`؛ بدون حذف |
| `order_items`, `order_item_modifiers` | کامل | خواندن سفارش‌های خودش؛ درج/ویرایش/حذف فقط روی سفارش باز خودش (بدون ستون `unit_cost`) |
| `order_payments`, `order_status_history` | کامل | خواندن سفارش‌های خودش؛ فقط درج روی سفارش باز خودش؛ بدون ویرایش/حذف |
| `purchases`, `purchase_items` | کامل | خواندن خریدهای خودش؛ فقط درج خرید خودش؛ بدون ویرایش/حذف |
| `waste_records`, `expense_categories`, `expenses`, `backups`, `audit_logs` | کامل | — |

**نکته اجرایی:** سیاست‌ها با توابع SQL `SECURITY DEFINER` (`current_app_role`،
`is_admin`، `is_staff`) نوشته می‌شوند تا خواندن نقش از `profiles` خودش درگیر RLS
نشود (حلقه بی‌نهایت نگیرد). هر جدول یک سیاست `admin_all` برای `admin` دارد و
سیاست‌های `staff_*` فقط روی جدول‌های فهرست‌شده وجود دارند.

---

## ۶. ایندکس‌ها (پرکاربردترین‌ها)

```sql
create index idx_orders_placed_at      on orders (placed_at desc);
create index idx_orders_status         on orders (status);
create index idx_order_items_order     on order_items (order_id);
create index idx_inventory_movements_i on inventory_movements (ingredient_id, created_at desc);
create index idx_waste_occurred        on waste_records (occurred_at desc);
create index idx_expenses_date         on expenses (incurred_date desc);
create index idx_audit_created         on audit_logs (created_at desc);
```

---

## ۷. وضعیت اجرا

| مورد | وضعیت |
| --- | --- |
| طرح‌ریزی منطقی (این سند) | ✅ انجام شده |
| اسکریپت‌های مهاجرت SQL | ✅ در مخزن و اعمال‌شده روی پروژه هاست — سه مهاجرت: `20261216190000_initial_schema.sql`، `20261216200000_simplify_roles.sql`، `20261216210000_grant_privileges.sql` |
| فعال‌سازی RLS (۲۷ جدول، سیاست‌ها فقط برای `authenticated`) | ✅ در مهاجرت‌ها (مدل نهایی: دو نقش `admin` / `staff`) |
| داده‌های اولیه (تنظیمات، روش‌های پرداخت، دسته‌های هزینه) | ✅ در مهاجرت (idempotent) |
| اعمال روی پروژه Supabase هاست‌شده | ✅ هر سه مهاجرت اعمال شد (`npx supabase db push --remote --yes`) |
| دسترسی‌های جدولی نقش‌های Supabase | ✅ در مهاجرت `grant_privileges` (service_role کامل، authenticated طبق RLS، anon فقط SELECT بدون ردیف) |
| بررسی RLS با کاربران واقعی | ✅ ۴۰ بررسی موفق + محدودیت ستونی `suppliers` (سپس داده‌های آزمایشی حذف شد) |
| ساخت اولین مدیر | ⏳ پس از ساخت کاربر در پنل + SQL موجود در README |

**نکات اجرایی پیاده‌سازی‌شده:**

- توابع کمکی نهایی: `current_app_role`، `is_admin`، `is_staff` (همه `SECURITY DEFINER` با `search_path = ''`)
- تریگرها: `handle_new_user` (ساخت پروفایل)، `log_product_price_change`
  (تاریخچه قیمت)، `set_updated_at` و تابع `log_audit` برای ممیزی
- سیاست‌ها: `admin_all` روی هر ۲۷ جدول + سیاست‌های `staff_*` فقط روی جدول‌های مجاز
  کارمند؛ محدودسازی ستون‌های حساس با GRANT ستونی؛ آزمون ساختاری مهاجرت‌ها این قواعد را تضمین می‌کند
- ستون‌های سفارش‌ها: `cashier_id` به `created_by` تغییر نام یافت و `waiter_id` حذف شد
- اولین کاربر: پس از ساخت در پنل Supabase، با SQL موجود در README نقش `admin` می‌گیرد
  (کاربران بعدی از صفحه `/users` توسط مدیر ساخته می‌شوند)

> هر تغییر طرح در آینده با افزودن مهاجرت جدید (`npx supabase migration new <name>`)
> اعمال می‌شود؛ مهاجرت‌های قبلی هرگز ویرایش نمی‌شوند (تاریخچه تمیز).
