/**
 * شکل استاندارد برگشتی همهٔ Server Action های فرم.
 * همهٔ اکشن‌های فرم باید امضای `(prev, formData) => Promise<ActionState>` داشته باشند.
 *
 * - خطا (اعتبارسنجی یا دیتابیس): `{ error: "پیام فارسی" }` — فرم مقادیر کاربر را حفظ می‌کند.
 * - موفقیت: `{ success: "پیام فارسی" }` + revalidatePath — UI با toast اطلاع می‌دهد.
 * - redirect فقط برای ناوبری واقعی (ورود/خروج، صفحهٔ سفارش) استفاده می‌شود، نه برای گزارش وضعیت.
 */
export type ActionState = {
  error?: string;
  success?: string;
};

/** حالت اولیه برای useActionState. */
export const initialActionState: ActionState = {};

export function actionError(message: string): ActionState {
  return { error: message };
}

export function actionSuccess(message: string): ActionState {
  return { success: message };
}
