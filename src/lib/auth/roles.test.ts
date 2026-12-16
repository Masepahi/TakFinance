import { describe, expect, it } from "vitest";
import {
  ROLES,
  ROLE_DESCRIPTIONS,
  ROLE_LABELS,
  canManageSettings,
  canManageUsers,
  isRole,
  wouldRemoveLastAdmin,
} from "./roles";
import { isProtectedPath, isPublicPath } from "./routes";

describe("نقش‌های کاربری", () => {
  it("چهار نقش با کدهای مورد انتظار دارد", () => {
    expect(ROLES).toEqual(["admin", "manager", "cashier", "barista"]);
  });

  it("برای هر نقش برچسب و توضیح فارسی دارد", () => {
    for (const role of ROLES) {
      expect(ROLE_LABELS[role].trim().length).toBeGreaterThan(1);
      expect(ROLE_DESCRIPTIONS[role].trim().length).toBeGreaterThan(10);
    }
    expect(ROLE_LABELS.admin).toBe("مدیر");
    expect(ROLE_LABELS.cashier).toBe("صندوق‌دار");
  });

  it("isRole فقط مقادیر معتبر را می‌پذیرد", () => {
    expect(isRole("admin")).toBe(true);
    expect(isRole("barista")).toBe(true);
    expect(isRole("superadmin")).toBe(false);
    expect(isRole("")).toBe(false);
    expect(isRole(null)).toBe(false);
    expect(isRole(undefined)).toBe(false);
    expect(isRole(123)).toBe(false);
  });

  it("فقط مدیر می‌تواند کاربران را مدیریت کند", () => {
    expect(canManageUsers("admin")).toBe(true);
    for (const role of ["manager", "cashier", "barista", "none", null, undefined] as const) {
      expect(canManageUsers(role), String(role)).toBe(false);
    }
  });

  it("مدیر و سرپرست می‌توانند تنظیمات را تغییر دهند", () => {
    expect(canManageSettings("admin")).toBe(true);
    expect(canManageSettings("manager")).toBe(true);
    expect(canManageSettings("cashier")).toBe(false);
    expect(canManageSettings("barista")).toBe(false);
    expect(canManageSettings("none")).toBe(false);
    expect(canManageSettings(null)).toBe(false);
  });

  it("محافظت از آخرین مدیر فعال درست کار می‌کند", () => {
    // آخرین مدیر فعال را نمی‌توان برکنار/غیرفعال کرد
    expect(wouldRemoveLastAdmin(1, true, false)).toBe(true);
    // وقتی بیش از یک مدیر فعال هست، برکناری مجاز است
    expect(wouldRemoveLastAdmin(2, true, false)).toBe(false);
    // اگر هدف اصلاً مدیر فعال نباشد، محدودیتی نیست
    expect(wouldRemoveLastAdmin(1, false, false)).toBe(false);
    // اگر بعد از تغییر هنوز مدیر فعال باشد (مثلاً فقط تغییر نام)، محدودیتی نیست
    expect(wouldRemoveLastAdmin(1, true, true)).toBe(false);
  });
});

describe("قواعد مسیرهای عمومی و محافظت‌شده", () => {
  it("ورود، تأیید هویت و سلامت سیستم عمومی‌اند", () => {
    expect(isPublicPath("/login")).toBe(true);
    expect(isPublicPath("/auth/callback")).toBe(true);
    expect(isPublicPath("/health")).toBe(true);
  });

  it("مسیرهای ماژول‌ها محافظت‌شده‌اند", () => {
    for (const path of ["/", "/orders", "/users", "/settings", "/healthz-extra"]) {
      expect(isProtectedPath(path), path).toBe(true);
    }
  });

  it("پیشوندهای مشابه مسیر عمومی را اشتباه نمی‌گیرد", () => {
    expect(isPublicPath("/logins")).toBe(false);
    expect(isPublicPath("/health-check")).toBe(false);
  });
});
