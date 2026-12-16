/**
 * گاردهای دسترسی سمت سرور برای صفحه‌های مدیریتی.
 * کنترل واقعی در Server Actions و RLS پایگاه داده هم انجام می‌شود.
 */

import "server-only";
import { redirect } from "next/navigation";
import { getCurrentUser, type SessionUser } from "./session";

/** صفحه‌های مدیریتی: فقط admin؛ staff به صفحه سفارش هدایت می‌شود. */
export async function requireAdminPage(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  if (user.role !== "admin") {
    redirect("/orders");
  }
  return user;
}

/** صفحه‌های مشترک (سفارش/خرید): هر دو نقش، پس از ورود. */
export async function requireStaffOrAdminPage(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  return user;
}
