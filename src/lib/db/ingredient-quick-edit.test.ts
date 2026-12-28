import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * قرارداد ویرایش سریع ماده اولیه از داخل فرم خرید (بازخورد تست Production):
 *  - اصلاح نام/دسته/واحد پایه از روی سبد خرید
 *  - محافظت از داده: واحد پایه فقط قبل از اولین موجودی و ورود به رسپی
 *  - جلوگیری از نام تکراری و ثبت Audit در پایگاه داده
 */
const read = (rel: string) => readFileSync(path.join(process.cwd(), rel), "utf8");
const migration = read("supabase/migrations/20261228090000_ingredient_quick_edit.sql").toLowerCase();

describe("مهاجرت ۲۰۲۶۱۲۲۸۰۹۰۰۰۰ — ویرایش سریع ماده اولیه", () => {
  const fn = migration.slice(migration.indexOf("create or replace function public.quick_update_ingredient"));

  it("مدیر و کارمند مجاز‌اند و ورودی‌ها اعتبارسنجی می‌شوند", () => {
    expect(fn).toContain("if not (public.is_admin() or public.is_staff()) then");
    expect(fn).toContain("نام ماده اولیه کوتاه است");
    expect(fn).toContain("p_unit not in ('g', 'ml', 'unit')");
    expect(fn).toContain("ماده اولیه یافت نشد");
  });

  it("نام تکراری (به‌جز خود ردیف) در پایگاه داده رد می‌شود", () => {
    expect(fn).toContain("lower(btrim(i.name)) = lower(v_name) and i.id <> p_id");
    expect(fn).toContain("ماده اولیه تکراری است");
  });

  it("تغییر واحد پایه فقط قبل از اولین موجودی و ورود به دستور پخت مجاز است", () => {
    expect(fn).toContain("if p_unit <> v_ing.unit then");
    expect(fn).toContain("select coalesce(sum(quantity), 0) into v_old_qty");
    expect(fn).toContain("واحد پایه فقط قبل از اولین خرید قابل تغییر است");
    expect(fn).toContain("from public.recipe_items ri");
    expect(fn).toContain("در دستور پخت استفاده شده و واحد پایه آن قابل تغییر نیست");
  });

  it("نام/دسته/واحد به‌روز و تغییرات در Audit ثبت می‌شود", () => {
    expect(fn).toContain("set name = v_name");
    expect(fn).toContain("unit = p_unit");
    expect(fn).toContain("insert into public.audit_logs");
    expect(fn).toContain("'update', 'ingredient'");
    expect(fn).toContain("revoke all on function public.quick_update_ingredient");
    expect(fn).toContain("grant execute on function public.quick_update_ingredient(uuid, text, text, text) to authenticated, service_role;");
    // هیچ داده یا جدولی حذف نمی‌شود
    expect(migration).not.toMatch(/delete\s+from/);
    expect(migration).not.toMatch(/drop\s+table/);
  });

  it("هیچ سیاست RLS جدیدی برای anon ساخته نمی‌شود", () => {
    expect(migration).not.toMatch(/create policy[^;]+to anon/);
    expect(migration).not.toMatch(/create policy[^;]+to public/);
  });
});

describe("اکشن و UI ویرایش قلم در فرم خرید", () => {
  const actions = read("src/app/(app)/purchases/actions.ts");
  const form = read("src/app/(app)/purchases/purchase-form.tsx");

  it("اکشن ویرایش، RPC مشترک را با اعتبارسنجی کامل صدا می‌زند", () => {
    expect(actions).toContain("quickUpdateIngredientAction");
    const start = actions.indexOf("export async function quickUpdateIngredientAction");
    const end = actions.indexOf("export async function", start + 10);
    const body = actions.slice(start, end === -1 ? undefined : end);
    expect(body).toContain('rpc("quick_update_ingredient"');
    expect(body).toContain("ماده اولیه‌ای با همین نام قبلاً ثبت شده است.");
    expect(body).toContain('["g", "ml", "unit"].includes(unit)');
    expect(body).toContain("revalidatePath(\"/ingredients\")");
  });

  it("هر ردیف سبد خرید دکمه ویرایش مشخصات (نام/دسته/واحد) دارد", () => {
    expect(form).toContain("ویرایش مشخصات قلم");
    expect(form).toContain("openEdit");
    expect(form).toContain("saveEdit");
    expect(form).toContain("quickUpdateIngredientAction");
    expect(form).toContain("ویرایش مشخصات «");
    expect(form).toContain("واحد پایه فقط قبل از اولین خرید");
    expect(form).toContain("setOverrides");
    // دسته‌بندی همیشه در دسترس است (datalist خارج از شرط باز بودن فرم قلم جدید)
    expect(form).toContain('<datalist id="purchase-ingredient-categories">');
    expect(form.indexOf("<datalist")).toBeLessThan(form.indexOf("quickOpen ? ("));
    // تغییر واحد پایه، واحد انتخابی سبد را هم تنظیم می‌کند
    expect(form).toContain("l.ingredient_id === updated.id");
  });
});

describe("POS — روش پرداخت بدون پیش‌فرض", () => {
  const orderForm = read("src/app/(app)/orders/order-form.tsx");

  it("هیچ روش پرداختی از قبل انتخاب نیست و عدم انتخاب خطا می‌دهد", () => {
    expect(orderForm).toContain('useState<"cash" | "card" | "transfer" | "split" | null>(null)');
    expect(orderForm).toContain("روش پرداخت را انتخاب کنید.");
    // بررسی قبل از resolvePayments تا با مقدار null فراخوانی نشود
    expect(orderForm).toContain("if (total > 0 && !payMode)");
    expect(orderForm).toMatch(/payMode\s*\?\s*resolvePayments/);
    // ریست بعد از ثبت موفق هم بدون روش پرداخت است
    expect(orderForm).toContain("setPayMode(null)");
    // نشانگر بصری برای حالت بدون انتخاب
    expect(orderForm).toContain("payMode === null");
  });
});
