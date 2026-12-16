/**
 * ابزارهای خروجی CSV سازگار با اکسل فارسی (UTF-8 با BOM) و فهرست جدول‌های
 * پشتیبان‌گیری.
 */

/** BOM برای نمایش صحیح فارسی در اکسل */
export const UTF8_BOM = "\uFEFF";

function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  let text: string;
  if (typeof value === "object") {
    text = JSON.stringify(value);
  } else {
    text = String(value);
  }
  // اگر مقدار با کاراکترهای فرمول اکسل شروع شود، برای جلوگیری از تزریق فرمول
  // یک کلمه‌ی نقل‌قول ابتدایی اضافه می‌شود (Excel آن را متن می‌بیند).
  if (/^[=+\-@]/.test(text)) {
    text = "'" + text;
  }
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

/** تبدیل آرایه ردیف‌ها به متن CSV (ستون‌ها از کلیدهای ردیف اول یا ستون‌های صریح) */
export function toCsv(
  rows: Array<Record<string, unknown>>,
  columns?: string[],
): string {
  const cols =
    columns ??
    Array.from(
      rows.reduce<Set<string>>((set, row) => {
        Object.keys(row).forEach((key) => set.add(key));
        return set;
      }, new Set<string>()),
    );
  if (cols.length === 0) return "";
  const header = cols.map(escapeCsvCell).join(",");
  const body = rows.map((row) => cols.map((col) => escapeCsvCell(row[col])).join(","));
  return [header, ...body].join("\r\n");
}

export function csvWithBom(rows: Array<Record<string, unknown>>, columns?: string[]): string {
  const text = toCsv(rows, columns);
  return text ? UTF8_BOM + text : UTF8_BOM;
}

/**
 * جدول‌های پشتیبان‌گیری به ترتیب وابستگی خارج‌کلیدی (والدها قبل از فرزندان).
 * برای پشتیبان‌گیری کامل و اسکریپت بازیابی استفاده می‌شود.
 */
export const BACKUP_TABLES = [
  "profiles",
  "settings",
  "payment_methods",
  "categories",
  "suppliers",
  "ingredients",
  "ingredient_pack_sizes",
  "products",
  "product_price_history",
  "recipes",
  "recipe_items",
  "customization_groups",
  "customization_options",
  "inventory_items",
  "inventory_movements",
  "purchases",
  "purchase_items",
  "orders",
  "order_items",
  "order_item_modifiers",
  "order_payments",
  "order_status_history",
  "waste_records",
  "expense_categories",
  "expenses",
  "backups",
  "audit_logs",
  "user_devices",
] as const;

export type BackupTable = (typeof BACKUP_TABLES)[number];

export function isBackupTable(name: string): name is BackupTable {
  return (BACKUP_TABLES as readonly string[]).includes(name);
}

/** حجم خوانا برای نمایش (KB/MB) */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "۰ بایت";
  if (bytes < 1024) return `${bytes} بایت`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} کیلوبایت`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} مگابایت`;
}
