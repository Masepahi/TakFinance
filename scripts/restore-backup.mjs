#!/usr/bin/env node
/**
 * بازگردانی پشتیبان JSON به پایگاه داده Supabase (ابزار مدیریتی، سمت کامپیوتر شما).
 *
 * استفاده:
 *   node --env-file=.env.local scripts/restore-backup.mjs path/to/backup.json --dry-run
 *   node --env-file=.env.local scripts/restore-backup.mjs path/to/backup.json --confirm
 *
 * ⚠️ حالت --confirm داده‌های جدول‌های موجود در فایل پشتیبان را در پروژه زنده
 * بازنویسی می‌کند. قبل از اجرا حتماً یک پشتیبان تازه بگیرید و --dry-run را اجرا کنید.
 * این ابزار نیازمند SUPABASE_SERVICE_ROLE_KEY در محیط است (فقط روی کامپیوتر شخصی؛
 * هرگز کلید را در مرورگر یا مخزن قرار ندهید).
 */
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";

const [, , filePath, flag] = process.argv;
if (!filePath) {
  console.error("Usage: node --env-file=.env.local scripts/restore-backup.mjs <backup.json> [--dry-run|--confirm]");
  process.exit(2);
}
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) {
  console.error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.");
  process.exit(2);
}

const ORDER = [
  "profiles", "settings", "payment_methods", "categories", "suppliers", "ingredients",
  "ingredient_pack_sizes", "products", "product_price_history", "recipes", "recipe_items",
  "customization_groups", "customization_options", "inventory_items", "inventory_movements",
  "purchases", "purchase_items", "orders", "order_items", "order_item_modifiers",
  "order_payments", "order_status_history", "waste_records", "expense_categories",
  "expenses", "backups", "audit_logs", "user_devices",
];
const UUID_PK = new Set(["settings"]); // settings.id is boolean, all other tables have uuid id

const raw = readFileSync(filePath, "utf8");
const payload = JSON.parse(raw);
if (!payload?.data || typeof payload.data !== "object") {
  console.error("Invalid backup file: missing data object.");
  process.exit(2);
}
const tables = Object.keys(payload.data).filter((t) => ORDER.includes(t));
const totalRows = tables.reduce((s, t) => s + payload.data[t].length, 0);
console.log(`Backup created at: ${payload.meta?.createdAt ?? "?"} · app version: ${payload.meta?.appVersion ?? "?"}`);
console.log(`sha256: ${createHash("sha256").update(raw).digest("hex")}`);
console.log(`Tables: ${tables.length} · total rows: ${totalRows}`);
for (const t of tables) console.log(`  ${t.padEnd(24)} ${payload.data[t].length} rows`);

if (flag !== "--confirm") {
  console.log("DRY RUN: no changes were made. Pass --confirm to overwrite live data.");
  process.exit(0);
}

const { createClient } = await import("../node_modules/@supabase/supabase-js/dist/index.mjs");
const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

// ۱) حذف داده‌های فعلی به ترتیب معکوس وابستگی
for (const table of [...ORDER].reverse()) {
  if (!tables.includes(table) && payload.data[table] === undefined) continue;
  if (!tables.includes(table)) continue;
  let query = db.from(table).delete();
  query = UUID_PK.has(table) ? query.eq("id", true) : query.neq("id", "00000000-0000-0000-0000-000000000000");
  const { error } = await query;
  if (error) {
    console.error(`Delete failed on ${table}: ${error.message}`);
    process.exit(1);
  }
  console.log(`cleared ${table}`);
}

// ۲) درج داده‌ها به ترتیب وابستگی (دسته‌های ۵۰۰تایی)
for (const table of ORDER) {
  const rows = payload.data[table];
  if (!Array.isArray(rows) || rows.length === 0) continue;
  for (let i = 0; i < rows.length; i += 500) {
    const chunk = rows.slice(i, i + 500);
    const { error } = await db.from(table).insert(chunk);
    if (error) {
      console.error(`Insert failed on ${table}: ${error.message}`);
      process.exit(1);
    }
  }
  console.log(`restored ${table}: ${rows.length} rows`);
}
console.log("Restore finished successfully.");
