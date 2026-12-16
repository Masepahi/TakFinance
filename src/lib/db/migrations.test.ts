import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * آزمون ساختاری مهاجرت‌های SQL — بدون نیاز به پایگاه داده زنده.
 *
 * هدف: تضمین اینکه:
 *  - همه جدول‌ها RLS دارند
 *  - مدل دسترسی نهایی دقیقاً دو نقش admin/staff دارد
 *  - admin روی همه جدول‌ها دسترسی کامل دارد
 *  - staff فقط به جدول‌های لازم برای ثبت سفارش و خرید دسترسی دارد و
 *    نمی‌تواند رکوردهای قطعی را ویرایش/حذف کند
 *  - ستون‌های حساس (بهای تمام‌شده، حاشیه سود، unit_cost) از staff پنهان‌اند
 */

const migrationsDir = path.join(process.cwd(), "supabase", "migrations");
const migrationFiles = readdirSync(migrationsDir)
  .filter((name) => name.endsWith(".sql"))
  .sort();

function readMigration(file: string): string {
  return readFileSync(path.join(migrationsDir, file), "utf8").toLowerCase();
}

function stripComments(sql: string): string {
  return sql
    .split("\n")
    .filter((line) => !line.trim().startsWith("--"))
    .join("\n");
}

const allSql = migrationFiles.map(readMigration).join("\n");
const rolesFile =
  migrationFiles.find((file) => file.includes("simplify_roles")) ?? "";
const rolesSql = rolesFile ? stripComments(readMigration(rolesFile)) : "";
const grantsSql = stripComments(
  readMigration(
    migrationFiles.find((file) => file.includes("grant_privileges")) ?? "",
  ),
);

const EXPECTED_TABLES = [
  "audit_logs",
  "backups",
  "categories",
  "customization_groups",
  "customization_options",
  "expense_categories",
  "expenses",
  "ingredient_pack_sizes",
  "ingredients",
  "inventory_items",
  "inventory_movements",
  "order_item_modifiers",
  "order_items",
  "order_payments",
  "order_status_history",
  "orders",
  "payment_methods",
  "product_price_history",
  "products",
  "profiles",
  "purchase_items",
  "purchases",
  "recipe_items",
  "recipes",
  "settings",
  "suppliers",
  "waste_records",
];

describe("مهاجرت‌های SQL — ساختار و امنیت", () => {
  it("فایل‌های مهاجرت نام زمان‌دار استاندارد دارند", () => {
    expect(migrationFiles.length).toBeGreaterThanOrEqual(3);
    for (const file of migrationFiles) {
      expect(file, file).toMatch(/^\d{14}_[a-z0-9_]+\.sql$/);
    }
    expect(rolesFile).not.toBe("");
    expect(grantsSql).not.toBe("");
  });

  it("همه جدول‌های مستندشده ساخته می‌شوند", () => {
    const created = [
      ...new Set(
        [...allSql.matchAll(/create table public\.([a-z_]+)\s*\(/g)].map(
          (m) => m[1],
        ),
      ),
    ].sort();
    expect(created).toEqual([...EXPECTED_TABLES].sort());
  });

  it("RLS روی تک‌تک جدول‌ها فعال است", () => {
    for (const table of EXPECTED_TABLES) {
      expect(
        allSql,
        `RLS برای جدول ${table} فعال نشده است`,
      ).toMatch(
        new RegExp(`alter table public\\.${table} enable row level security`),
      );
    }
  });
});

describe("مهاجرت ساده‌سازی نقش‌ها — دو نقش admin / staff", () => {
  it("قید نقش فقط admin و staff را می‌پذیرد", () => {
    expect(rolesSql).toContain("check (role in ('admin', 'staff'))");
    expect(rolesSql).toMatch(/alter column role set default 'staff'/);
  });

  it("هیچ اشاره‌ای به نقش‌های قدیمی در کد مهاجرت نیست", () => {
    expect(rolesSql).not.toMatch(/\b(manager|cashier|barista|waiter)\b/);
  });

  it("توابع کمکی قدیمی حذف و is_staff اضافه شده است", () => {
    expect(rolesSql).toMatch(/drop function if exists public\.is_manager_or_admin\(\)/);
    expect(rolesSql).toMatch(/drop function if exists public\.is_active_staff\(\)/);
    expect(rolesSql).toMatch(/create or replace function public\.is_staff\(\)/);
    expect(rolesSql).not.toMatch(/create or replace function public\.is_manager_or_admin/);
  });

  it("همه جدول‌ها سیاست admin_all با دسترسی کامل دارند", () => {
    for (const table of EXPECTED_TABLES) {
      expect(
        rolesSql,
        `سیاست admin_all برای ${table} وجود ندارد`,
      ).toMatch(
        new RegExp(
          `create policy "admin_all" on public\\.${table} for all to authenticated\\s+using \\(public\\.is_admin\\(\\)\\) with check \\(public\\.is_admin\\(\\)\\)`,
        ),
      );
    }
  });

  it("staff فقط به جدول‌های مجاز سیاست دارد", () => {
    const staffTables = [
      ...new Set(
        [
          ...rolesSql.matchAll(
            /create policy "staff_[^"]+"\s+on public\.([a-z_]+)\s+for/g,
          ),
        ].map((m) => m[1]),
      ),
    ].sort();

    expect(staffTables).toEqual(
      [
        "customization_groups",
        "customization_options",
        "ingredient_pack_sizes",
        "ingredients",
        "order_item_modifiers",
        "order_items",
        "order_payments",
        "order_status_history",
        "orders",
        "payment_methods",
        "products",
        "profiles",
        "purchase_items",
        "purchases",
        "suppliers",
      ].sort(),
    );
  });

  it("staff به جدول‌های مالی/مدیریتی/انبار/گزارش هیچ دسترسی ندارد", () => {
    for (const forbidden of [
      "settings",
      "categories",
      "product_price_history",
      "recipes",
      "recipe_items",
      "inventory_items",
      "inventory_movements",
      "waste_records",
      "expense_categories",
      "expenses",
      "backups",
      "audit_logs",
    ]) {
      expect(
        rolesSql,
        `staff نباید به ${forbidden} دسترسی داشته باشد`,
      ).not.toMatch(
        new RegExp(`create policy "staff_[^"]+"\\s+on public\\.${forbidden}\\s`),
      );
    }
  });

  it("staff نمی‌تواند رکوردهای قطعی را ویرایش یا حذف کند", () => {
    // خریدها، اقلام خرید، پرداخت‌ها و تاریخچه وضعیت: بدون update/delete برای staff
    expect(rolesSql).not.toMatch(
      /create policy "staff_(update|delete)[^"]*"\s+on public\.(purchases|purchase_items|order_payments|order_status_history)\s/,
    );
    // سفارش‌ها: بدون delete برای staff
    expect(rolesSql).not.toMatch(
      /create policy "staff_delete[^"]*"\s+on public\.orders\s/,
    );
    // ویرایش سفارش فقط وقتی باز است (using: status = 'open')
    expect(rolesSql).toMatch(
      /create policy "staff_update_own_open_orders" on public\.orders for update to authenticated\s+using \([\s\S]*?and status = 'open'\s*\)/,
    );
    // اقلام و پرداخت‌های سفارش فقط روی سفارش بازِ خودِ کاربر قابل افزودن‌اند
    const openOrderRefs = rolesSql.match(/and o\.status = 'open'/g) ?? [];
    expect(openOrderRefs.length).toBeGreaterThanOrEqual(8);
  });

  it("دسترسی staff به ستون‌های حساس محدود شده است", () => {
    for (const table of [
      "products",
      "ingredients",
      "suppliers",
      "ingredient_pack_sizes",
      "order_items",
    ]) {
      expect(rolesSql).toMatch(
        new RegExp(`revoke select on public\\.${table} from authenticated`),
      );
    }

    // محصولات: staff فقط نام، قیمت و فعال بودن را می‌بیند (بدون cost_cache و margin_cache)
    expect(rolesSql).toMatch(
      /grant select \(id, name, price, is_active\) on public\.products to authenticated/,
    );
    expect(rolesSql).not.toMatch(/grant select[^;]*cost_cache/);
    expect(rolesSql).not.toMatch(/grant select[^;]*margin_cache/);

    // اقلام سفارش: unit_cost برای نقش authenticated قابل خواندن/درج نیست
    const orderItemsGrants = rolesSql.match(/grant (select|insert|update) \([^)]*\)\s+on public\.order_items/g) ?? [];
    expect(orderItemsGrants.length).toBeGreaterThanOrEqual(3);
    for (const grantLine of orderItemsGrants) {
      expect(grantLine).not.toContain("unit_cost");
    }
  });

  it("ستون‌های پرداخت خرید اضافه شده‌اند", () => {
    for (const column of ["payment_method_id", "paid_amount", "payment_note", "paid_at"]) {
      expect(rolesSql, column).toContain(`add column if not exists ${column}`);
    }
  });

  it("هیچ سیاستی برای کاربران ناشناس (anon) تعریف نشده است", () => {
    expect(allSql).not.toMatch(/create policy[^;]+to anon/);
    expect(allSql).not.toMatch(/create policy[^;]+to public/);
  });
});

describe("مهاجرت اعطای دسترسی‌ها (grant_privileges)", () => {
  it("service_role دسترسی کامل به جدول‌ها و توابع دارد", () => {
    expect(grantsSql).toMatch(
      /grant select, insert, update, delete on all tables in schema public to service_role/,
    );
    expect(grantsSql).toMatch(/grant execute on all functions in schema public to service_role/);
  });

  it("authenticated روی همه جدول‌ها دسترسی جدولی دارد (محدود به RLS)", () => {
    expect(grantsSql).toMatch(
      /grant select, insert, update, delete on table public\.%i to authenticated/,
    );
  });

  it("محدودیت ستونی جدول‌های حساس بعد از اعطای عمومی دوباره اعمال شده است", () => {
    for (const table of [
      "products",
      "ingredients",
      "suppliers",
      "ingredient_pack_sizes",
      "order_items",
    ]) {
      expect(grantsSql).toMatch(
        new RegExp(`revoke select on public\\.${table} from authenticated`),
      );
    }
    expect(grantsSql).toMatch(
      /grant select \(id, name, price, is_active\) on public\.products to authenticated/,
    );
    expect(grantsSql).not.toMatch(/grant select[^;]*cost_cache/);
    expect(grantsSql).not.toMatch(/grant select[^;]*margin_cache/);
  });

  it("anon فقط SELECT دارد و هیچ نوشتنی ندارد", () => {
    expect(grantsSql).toMatch(/grant select on all tables in schema public to anon/);
    expect(grantsSql).not.toMatch(/grant[^;]*insert[^;]*to anon/);
    expect(grantsSql).not.toMatch(/grant[^;]*update[^;]*to anon/);
    expect(grantsSql).not.toMatch(/grant[^;]*delete[^;]*to anon/);
  });

  it("اجرای توابع از anon و public گرفته شده است", () => {
    expect(grantsSql).toMatch(
      /revoke execute on all functions in schema public from public, anon/,
    );
  });
});
