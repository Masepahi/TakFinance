import { describe, expect, it } from "vitest";
import {
  ROLES,
  ROLE_DESCRIPTIONS,
  ROLE_LABELS,
  canManageSettings,
  canManageUsers,
  canRegisterOrders,
  canRegisterPurchases,
  homePathForRole,
  isRole,
  wouldRemoveLastAdmin,
} from "./roles";
import { isProtectedPath, isPublicPath } from "./routes";

describe("نقش‌های کاربری — مدل دو نقشی", () => {
  it("دقیقاً دو نقش admin و staff دارد", () => {
    expect(ROLES).toEqual(["admin", "staff"]);
  });

  it("نقش‌های قدیمی (manager/cashier/barista/waiter) کاملاً حذف شده‌اند", () => {
    for (const oldRole of ["manager", "cashier", "barista", "waiter"]) {
      expect(isRole(oldRole), oldRole).toBe(false);
    }
  });

  it("برای هر نقش برچسب و توضیح فارسی دارد", () => {
    for (const role of ROLES) {
      expect(ROLE_LABELS[role].trim().length).toBeGreaterThan(1);
      expect(ROLE_DESCRIPTIONS[role].trim().length).toBeGreaterThan(10);
    }
    expect(ROLE_LABELS.admin).toBe("مدیر");
    expect(ROLE_LABELS.staff).toBe("کارمند");
  });

  it("isRole فقط admin و staff را می‌پذیرد", () => {
    expect(isRole("admin")).toBe(true);
    expect(isRole("staff")).toBe(true);
    expect(isRole("superadmin")).toBe(false);
    expect(isRole("")).toBe(false);
    expect(isRole(null)).toBe(false);
    expect(isRole(undefined)).toBe(false);
    expect(isRole(123)).toBe(false);
  });

  it("فقط مدیر می‌تواند کاربران را مدیریت کند", () => {
    expect(canManageUsers("admin")).toBe(true);
    for (const role of ["staff", "none", null, undefined] as const) {
      expect(canManageUsers(role), String(role)).toBe(false);
    }
  });

  it("فقط مدیر به تنظیمات دسترسی دارد", () => {
    expect(canManageSettings("admin")).toBe(true);
    for (const role of ["staff", "none", null, undefined] as const) {
      expect(canManageSettings(role), String(role)).toBe(false);
    }
  });

  it("ثبت سفارش و خرید فقط برای مدیر و کارمند مجاز است", () => {
    expect(canRegisterOrders("admin")).toBe(true);
    expect(canRegisterOrders("staff")).toBe(true);
    expect(canRegisterOrders("none")).toBe(false);
    expect(canRegisterOrders(null)).toBe(false);

    expect(canRegisterPurchases("admin")).toBe(true);
    expect(canRegisterPurchases("staff")).toBe(true);
    expect(canRegisterPurchases("none")).toBe(false);
    expect(canRegisterPurchases(null)).toBe(false);
  });

  it("صفحه شروع هر نقش درست است", () => {
    expect(homePathForRole("admin")).toBe("/");
    expect(homePathForRole("staff")).toBe("/orders");
    expect(homePathForRole("none")).toBe("/");
    expect(homePathForRole(null)).toBe("/");
  });

  it("محافظت از آخرین مدیر فعال درست کار می‌کند", () => {
    // آخرین مدیر فعال را نمی‌توان برکنار/غیرفعال کرد
    expect(wouldRemoveLastAdmin(1, true, false)).toBe(true);
    // وقتی بیش از یک مدیر فعال هست، برکناری مجاز است
    expect(wouldRemoveLastAdmin(2, true, false)).toBe(false);
    // اگر هدف اصلاً مدیر فعال نباشد، محدودیتی نیست
    expect(wouldRemoveLastAdmin(1, false, false)).toBe(false);
    // اگر بعد از تغییر هنوز مدیر فعال باشد، محدودیتی نیست
    expect(wouldRemoveLastAdmin(1, true, true)).toBe(false);
  });
});

describe("قواعد مسیرهای عمومی و محافظت‌شده", () => {
  it("ورود، تأیید هویت و مسیرهای بازیابی رمز عمومی‌اند", () => {
    expect(isPublicPath("/login")).toBe(true);
    expect(isPublicPath("/auth/callback")).toBe(true);
    expect(isPublicPath("/forgot-password")).toBe(true);
    expect(isPublicPath("/reset-password")).toBe(true);
    expect(isPublicPath("/health")).toBe(false);
  });

  it("مسیرهای ماژول‌ها محافظت‌شده‌اند", () => {
    for (const path of ["/", "/orders", "/users", "/settings", "/health", "/healthz-extra"]) {
      expect(isProtectedPath(path), path).toBe(true);
    }
  });

  it("پیشوندهای مشابه مسیر عمومی را اشتباه نمی‌گیرد", () => {
    expect(isPublicPath("/logins")).toBe(false);
    expect(isPublicPath("/health-check")).toBe(false);
  });
});
