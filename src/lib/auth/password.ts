/**
 * قواعد و ابزارهای بازیابی/تغییر رمز عبور — خالص و قابل آزمون.
 */

export const MIN_PASSWORD_LENGTH = 8;
export const MAX_PASSWORD_LENGTH = 72;

/** اعتبارسنجی رمز جدید و تکرار آن؛ در صورت خطا پیام فارسی، وگرنه null */
export function validateNewPassword(
  password: string,
  confirmPassword: string,
): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return "رمز عبور باید حداقل ۸ کاراکتر باشد.";
  }
  if (password.length > MAX_PASSWORD_LENGTH) {
    return `رمز عبور نباید بیشتر از ${MAX_PASSWORD_LENGTH} کاراکتر باشد.`;
  }
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    return "رمز عبور باید شامل حروف و عدد باشد.";
  }
  if (password !== confirmPassword) {
    return "تکرار رمز عبور با رمز جدید یکسان نیست.";
  }
  return null;
}

/** ساخت آدرس بازگشت بازیابی رمز روی دامنه فعلی (redirectTo) */
export function buildResetRedirectUrl(origin: string): string {
  return `${origin.replace(/\/+$/, "")}/reset-password`;
}

/**
 * ساخت origin از هدرهای درخواست (سازگار با localhost و Vercel).
 * در Vercel هدرهای x-forwarded-proto و x-forwarded-host مقدار درست دامنه را می‌دهند.
 */
export function buildOriginFromHeaders(
  forwardedProto: string | null,
  host: string | null,
): string | null {
  if (!host) return null;
  const isLocal = /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host);
  const proto = forwardedProto?.split(",")[0]?.trim() || (isLocal ? "http" : "https");
  return `${proto}://${host}`;
}

/** ترجمه پیام خطای Supabase در تغییر رمز به فارسی کاربرپسند */
export function translatePasswordUpdateError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("different") || m.includes("same")) {
    return "رمز عبور جدید باید با رمز قبلی متفاوت باشد.";
  }
  if (m.includes("weak") || m.includes("short") || m.includes("password")) {
    return "رمز عبور ضعیف است؛ حداقل ۸ کاراکتر شامل حروف و عدد انتخاب کنید.";
  }
  if (m.includes("session") || m.includes("expired") || m.includes("jwt") || m.includes("token")) {
    return "نشست بازیابی منقضی شده است؛ لطفاً دوباره درخواست بازیابی رمز دهید.";
  }
  return "تغییر رمز عبور ناموفق بود. لطفاً دوباره تلاش کنید.";
}
