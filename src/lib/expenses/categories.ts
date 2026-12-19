/**
 * طبقه‌بندی هزینه‌ها — خالص و مشترک بین فرم، فهرست و گزارش‌ها.
 *
 * قاعده: «ثابت» فقط اجاره و حقوق؛ بقیه دسته‌ها «متغیر» هستند.
 * کدهای قدیمی (rent/salary/utilities/internet/repair/other) حفظ شده‌اند تا
 * رکوردهای تاریخی بدون تغییر بمانند؛ دسته‌های جدید فقط اضافه می‌شوند.
 */

export type ExpenseKind = "fixed" | "variable";

export interface ExpenseCategoryDef {
  code: string;
  name: string;
  kind: ExpenseKind;
}

/** دسته‌بندی‌های استاندارد هزینه (کدها با expense_categories.code یکسان‌اند) */
export const EXPENSE_CATEGORIES: ExpenseCategoryDef[] = [
  { code: "rent", name: "اجاره", kind: "fixed" },
  { code: "salary", name: "حقوق", kind: "fixed" },
  { code: "materials", name: "مواد اولیه", kind: "variable" },
  { code: "operating", name: "هزینه جاری", kind: "variable" },
  { code: "utilities", name: "قبوض (برق، آب، گاز)", kind: "variable" },
  { code: "internet", name: "اینترنت", kind: "variable" },
  { code: "repair", name: "تعمیرات و نگهداری", kind: "variable" },
  { code: "ads", name: "تبلیغات", kind: "variable" },
  { code: "supplies", name: "لوازم مصرفی", kind: "variable" },
  { code: "capital", name: "لوازم سرمایه‌ای", kind: "variable" },
  { code: "other", name: "سایر", kind: "variable" },
];

export const EXPENSE_KIND_LABELS: Record<ExpenseKind, string> = {
  fixed: "هزینه ثابت",
  variable: "هزینه متغیر",
};

/** برچسب نمایشی یک کد هزینه (برای رکوردهای قدیمی با کد ناشناخته: null) */
export function expenseCategoryLabel(code: string | null | undefined): string | null {
  if (!code) return null;
  return EXPENSE_CATEGORIES.find((c) => c.code === code)?.name ?? null;
}

/** گزینه‌های یک نوع هزینه برای فرم (ابتدا نوع، سپس دسته) */
export function expenseCategoryOptions(kind: ExpenseKind): ExpenseCategoryDef[] {
  return EXPENSE_CATEGORIES.filter((c) => c.kind === kind);
}

/** اعتبارسنجی سمت سرور: کد باید یکی از دسته‌های شناخته‌شده باشد */
export function isExpenseCategoryCode(code: unknown): code is string {
  return typeof code === "string" && EXPENSE_CATEGORIES.some((c) => c.code === code);
}

export function isExpenseKind(value: unknown): value is ExpenseKind {
  return value === "fixed" || value === "variable";
}
