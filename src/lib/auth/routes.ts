/**
 * قواعد مسیرهای عمومی (بدون نیاز به ورود) — خالص و قابل آزمون.
 */

/** مسیرهایی که بدون ورود قابل دسترسی‌اند. (سلامت سیستم فقط برای مدیر است) */
export const PUBLIC_PATHS = ["/login", "/auth"] as const;

export function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

/** مسیرهایی که فقط با ورود قابل دسترسی‌اند (برای آزمون ساختار). */
export function isProtectedPath(pathname: string): boolean {
  return !isPublicPath(pathname);
}
