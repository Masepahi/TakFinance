/**
 * انواع حالت فرم‌های سرور اکشن (Server Action).
 * جدا از فایل‌های "use server" نگه داشته می‌شوند چون آن فایل‌ها فقط تابع async
 * صادر می‌کنند.
 *
 * شکل استاندارد همهٔ فرم‌ها `ActionState` از `@/lib/action-state` است؛ این فایل
 * فقط نوع‌های دارای فیلد اضافه یا سازگاری با `lib/auth` را نگه می‌دارد.
 */
import type { ActionState } from "@/lib/action-state";

/** ورود — همان شکل استاندارد ActionState (فقط خطا). */
export type SignInState = ActionState;

/**
 * درخواست بازیابی رمز عبور — فیلدهای اضافه دارد (وضعیت موفقیت + متن پیام
 * اختصاصی ایمیل) و نمی‌توان به ActionState تنزل داد.
 */
export interface PasswordResetRequestState {
  error?: string;
  success?: boolean;
  message?: string;
}
