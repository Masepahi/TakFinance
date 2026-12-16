/**
 * تبدیل خطاهای فنی پایگاه داده/شبکه به پیام فارسی قابل فهم برای کاربر.
 * پیام‌های کوتاه فارسی که خود توابع سرویس تولید می‌کنند (مثل «موجودی کافی نیست»)
 * حفظ می‌شوند؛ خطاهای انگلیسی یا کدهای فنی با پیام جایگزین نمایش داده می‌شوند.
 */
export function friendlyError(
  message: string | null | undefined,
  fallback: string,
): string {
  const m = (message ?? "").trim();
  if (!m) return fallback;
  const hasPersian = /[\u0600-\u06FF]/.test(m);
  const technical =
    /\b(PGRST\d+|SQLSTATE|SQL|violates|permission denied|relation|column|duplicate key|row-level security|JWT|fetch failed|ECONN|supabase|postgrest)\b/i.test(m);
  if (hasPersian && !technical && m.length <= 180) return m;
  return fallback;
}
