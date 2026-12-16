/**
 * انواع حالت فرم‌های سرور اکشن (Server Action).
 * جدا از فایل‌های "use server" نگه داشته می‌شوند چون آن فایل‌ها فقط تابع async
 * صادر می‌کنند.
 */

export interface SignInState {
  error?: string;
}

export interface PasswordResetRequestState {
  error?: string;
  success?: boolean;
  message?: string;
}

export interface UserActionState {
  error?: string;
}

export interface SettingsActionState {
  error?: string;
}
