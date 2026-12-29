/**
 * گاردهای دسترسی برای Server Action ها — نسخه مشترک جایگزین ۱۲ کپی محلی
 * requireAdmin در فایل‌های actions.ts. (کنترل واقعی در RLS هم انجام می‌شود.)
 */
import "server-only";
import { redirect } from "next/navigation";
import { getCurrentUser, type SessionUser } from "./session";

/** اکشن‌های مدیریتی: فقط admin؛ staff به صفحه سفارش هدایت می‌شود. */
export async function requireAdminAction(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "admin") redirect("/orders");
  return user;
}

/** اکشن‌های مشترک (سفارش/خرید): هر دو نقش، پس از ورود. */
export async function requireStaffOrAdminAction(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}
