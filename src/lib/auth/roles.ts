/**
 * نقش‌های کاربری و قواعد دسترسی — منطق خالص و قابل آزمون.
 *
 * مدل دسترسی ساده و دو نقشی است:
 *  - admin: دسترسی کامل به همه بخش‌ها و عملیات پایگاه داده
 *  - staff: فقط ثبت سفارش مشتری و ثبت خرید از تأمین‌کننده (و خواندن حداقلی
 *           محصول/تأمین‌کننده/واحد برای همین دو کار)
 *
 * این فایل «مبدأ واحد حقیقت» نقش‌ها در کل برنامه است. سیاست‌های RLS در
 * پایگاه داده همین دو نقش را با همان نام‌ها بررسی می‌کنند.
 */

export const ROLES = ["admin", "staff"] as const;

export type Role = (typeof ROLES)[number];

/** نقشی که برای کاربر بدون دسترسی/بدون ورود برگردانده می‌شود. */
export type EffectiveRole = Role | "none";

export const ROLE_LABELS: Record<Role, string> = {
  admin: "مدیر",
  staff: "کارمند",
};

export const ROLE_DESCRIPTIONS: Record<Role, string> = {
  admin: "دسترسی کامل به همه بخش‌ها: کاربران، تنظیمات، منو، انبار، مالی، گزارش‌ها و پشتیبان‌گیری",
  staff: "فقط ثبت سفارش مشتری و ثبت خرید از تأمین‌کننده",
};

/** صفحه شروع هر نقش پس از ورود. */
export function homePathForRole(role: EffectiveRole | null | undefined): string {
  return role === "staff" ? "/orders" : "/";
}

/** بررسی اینکه یک مقدار ورودی نقش معتبر است یا نه. */
export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

/** فقط مدیر می‌تواند کاربران و نقش‌ها را مدیریت کند. */
export function canManageUsers(role: EffectiveRole | null | undefined): boolean {
  return role === "admin";
}

/** فقط مدیر به تنظیمات کافه دسترسی دارد. */
export function canManageSettings(role: EffectiveRole | null | undefined): boolean {
  return role === "admin";
}

/** آیا این نقش می‌تواند سفارش مشتری ثبت کند؟ (مدیر و کارمند) */
export function canRegisterOrders(role: EffectiveRole | null | undefined): boolean {
  return role === "admin" || role === "staff";
}

/** آیا این نقش می‌تواند خرید از تأمین‌کننده ثبت کند؟ (مدیر و کارمند) */
export function canRegisterPurchases(role: EffectiveRole | null | undefined): boolean {
  return role === "admin" || role === "staff";
}

/** آیا کاربر می‌تواند تنها نسخه مدیر فعال را تغییر دهد؟ (محافظت از قفل‌شدن سیستم) */
export function wouldRemoveLastAdmin(
  currentAdminCount: number,
  targetIsActiveAdmin: boolean,
  nextIsActiveAdmin: boolean,
): boolean {
  return targetIsActiveAdmin && !nextIsActiveAdmin && currentAdminCount <= 1;
}
