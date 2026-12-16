import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * آزمون ساختاری مهاجرت‌های SQL — بدون نیاز به پایگاه داده زنده.
 *
 * هدف: تضمین اینکه هر جدول جدیدی که در آینده اضافه می‌شود حتماً RLS و سیاست
 * دسترسی دارد و جدول‌های حساس فقط‌افزودنی می‌مانند.
 */

const migrationsDir = path.join(process.cwd(), "supabase", "migrations");
const migrationFiles = readdirSync(migrationsDir).filter((name) =>
  name.endsWith(".sql"),
);
const sql = migrationFiles
  .map((file) => readFileSync(path.join(migrationsDir, file), "utf8"))
  .join("\n")
  .toLowerCase();

function createdTables(): string[] {
  const matches = [...sql.matchAll(/create table public\.([a-z_]+)\s*\(/g)];
  return [...new Set(matches.map((m) => m[1]))].sort();
}

function policyTypes(table: string): string[] {
  const pattern = new RegExp(
    `create policy\\s+"[^"]+"\\s+on public\\.${table}\\s+for\\s+(select|insert|update|delete)`,
    "g",
  );
  return [...sql.matchAll(pattern)].map((m) => m[1]);
}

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

describe("مهاجرت‌های SQL — یکپارچگی و امنیت", () => {
  it("دست‌کم یک فایل مهاجرت با نام زمان‌دار استاندارد وجود دارد", () => {
    expect(migrationFiles.length).toBeGreaterThanOrEqual(1);
    for (const file of migrationFiles) {
      expect(file, file).toMatch(/^\d{14}_[a-z0-9_]+\.sql$/);
    }
  });

  it("همه جدول‌های مستندشده در اسکیما ساخته می‌شوند", () => {
    expect(createdTables()).toEqual([...EXPECTED_TABLES].sort());
  });

  it("RLS روی تک‌تک جدول‌ها فعال است", () => {
    for (const table of createdTables()) {
      expect(
        sql,
        `RLS برای جدول ${table} فعال نشده است`,
      ).toMatch(
        new RegExp(`alter table public\\.${table} enable row level security`),
      );
    }
  });

  it("هر جدول حداقل یک سیاست RLS دارد", () => {
    for (const table of createdTables()) {
      expect(policyTypes(table).length, `جدول ${table} سیاست RLS ندارد`).toBeGreaterThan(0);
    }
  });

  it("جدول‌های فقط‌افزودنی هیچ سیاست ویرایش یا حذفی ندارند", () => {
    const appendOnly = [
      "audit_logs",
      "inventory_movements",
      "product_price_history",
    ];
    for (const table of appendOnly) {
      const types = policyTypes(table);
      expect(types, table).not.toContain("update");
      expect(types, table).not.toContain("delete");
    }
  });

  it("سیاست‌ها فقط برای کاربران واردشده (authenticated) تعریف شده‌اند، نه anon", () => {
    expect(sql).not.toMatch(/create policy[^;]+to anon/);
    expect(sql).not.toMatch(/create policy[^;]+to public/);
  });

  it("توابع کمکی نقش و تریگرها وجود دارند", () => {
    for (const fn of [
      "current_app_role",
      "is_admin",
      "is_manager_or_admin",
      "is_active_staff",
      "handle_new_user",
      "set_updated_at",
      "log_product_price_change",
      "log_audit",
    ]) {
      expect(sql, `تابع ${fn} تعریف نشده است`).toMatch(
        new RegExp(`create or replace function public\\.${fn}\\s*\\(`),
      );
    }
  });

  it("داده‌های مرجع (تنظیمات، روش پرداخت، دسته هزینه) درج می‌شوند", () => {
    expect(sql).toMatch(/insert into public\.settings/);
    expect(sql).toMatch(/insert into public\.payment_methods/);
    expect(sql).toMatch(/insert into public\.expense_categories/);
  });

  it("ستون‌های اسنپ‌شات و مبلغ کل تولیدشده در سفارش‌ها وجود دارند", () => {
    expect(sql).toMatch(/product_name text not null/);
    expect(sql).toMatch(/unit_price numeric\(14, 2\) not null/);
    expect(sql).toMatch(/unit_cost numeric\(14, 2\) not null/);
    expect(sql).toMatch(/total numeric\(14, 2\) generated always as/);
    expect(sql).toMatch(/line_total numeric\(14, 2\) generated always as/);
  });
});
