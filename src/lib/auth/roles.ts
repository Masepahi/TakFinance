/**
 * نقش‌های کاربری و قواعد دسترسی — منطق خالص و قابل آزمون.
 *
 * این فایل «مبدأ واحد حقیقت» نقش‌ها در کل برنامه است. سیاست‌های RLS در
 * پایگاه داده همین نقش‌ها را با همان نام‌ها بررسی می‌کنند.
 */

export const ROLES = ["admin", "manager", "cashier", "barista"] as const;

export type Role = (typeof ROLES)[number];

/** نقشی که برای کاربر بدون دسترسی/بدون ورود برگردانده می‌شود. */
export type EffectiveRole = Role | "none";

export const ROLE_LABELS: Record<Role, string> = {
  admin: "مدیر",
  manager: "سرپرست",
  cashier: "صندوق‌دار",
  barista: "گارسون",
};

export const ROLE_DESCRIPTIONS: Record<Role, string> = {
  admin: "دسترسی کامل: کاربران، تنظیمات، مالی و پشتیبان‌گیری",
  manager: "عملیات روزانه، گزارش‌ها و تنظیمات (بدون مدیریت کاربران)",
  cashier: "ثبت سفارش، دریافت پرداخت و مشاهده منو و انبار",
  barista: "مشاهده منو و انبار، سفارش‌های خود و ثبت ضایعات",
};

/** بررسی اینکه یک مقدار ورودی نقش معتبر است یا نه. */
export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

/** فقط مدیر می‌تواند کاربران و نقش‌ها را مدیریت کند. */
export function canManageUsers(role: EffectiveRole | null | undefined): boolean {
  return role === "admin";
}

/** مدیر و سرپرست می‌توانند تنظیمات کافه و روش‌های پرداخت را تغییر دهند. */
export function canManageSettings(role: EffectiveRole | null | undefined): boolean {
  return role === "admin" || role === "manager";
}

/** آیا کاربر می‌تواند تنها نسخه مدیر فعال را تغییر دهد؟ (محافظت از قفل‌شدن سیستم) */
export function wouldRemoveLastAdmin(
  currentAdminCount: number,
  targetIsActiveAdmin: boolean,
  nextIsActiveAdmin: boolean,
): boolean {
  return targetIsActiveAdmin && !nextIsActiveAdmin && currentAdminCount <= 1;
}
