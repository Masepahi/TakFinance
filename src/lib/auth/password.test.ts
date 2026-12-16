import { describe, expect, it } from "vitest";
import {
  buildOriginFromHeaders,
  buildResetRedirectUrl,
  translatePasswordUpdateError,
  validateNewPassword,
} from "./password";
import { isPublicPath } from "./routes";

describe("اعتبارسنجی رمز عبور جدید", () => {
  it("رمز معتبر و تکرار یکسان را می‌پذیرد", () => {
    expect(validateNewPassword("Cafe12345", "Cafe12345")).toBeNull();
  });

  it("رمز کوتاه را رد می‌کند", () => {
    expect(validateNewPassword("Ab123", "Ab123")).toContain("حداقل ۸");
  });

  it("رمز بدون حرف یا عدد را رد می‌کند", () => {
    expect(validateNewPassword("123456789", "123456789")).toContain("حروف و عدد");
    expect(validateNewPassword("abcdefgh", "abcdefgh")).toContain("حروف و عدد");
  });

  it("عدم تطابق تکرار رمز را گزارش می‌کند", () => {
    expect(validateNewPassword("Cafe12345", "Cafe54321")).toBe(
      "تکرار رمز عبور با رمز جدید یکسان نیست.",
    );
  });
});

describe("آدرس بازگشت بازیابی رمز (redirectTo)", () => {
  it("روی دامنه فعلی به /reset-password اشاره می‌کند", () => {
    expect(buildResetRedirectUrl("https://tak-yard.vercel.app")).toBe(
      "https://tak-yard.vercel.app/reset-password",
    );
    expect(buildResetRedirectUrl("https://tak-yard.vercel.app/")).toBe(
      "https://tak-yard.vercel.app/reset-password",
    );
  });

  it("origin از هدرهای Vercel و localhost درست ساخته می‌شود", () => {
    expect(buildOriginFromHeaders("https", "tak-yard.vercel.app")).toBe(
      "https://tak-yard.vercel.app",
    );
    expect(buildOriginFromHeaders(null, "localhost:3000")).toBe(
      "http://localhost:3000",
    );
    expect(buildOriginFromHeaders("https,http", "cafe.example.com")).toBe(
      "https://cafe.example.com",
    );
    expect(buildOriginFromHeaders("https", null)).toBeNull();
  });
});

describe("ترجمه خطای تغییر رمز", () => {
  it("پیام‌های رایج Supabase را فارسی می‌کند", () => {
    expect(translatePasswordUpdateError("New password should be different from the old password")).toContain("متفاوت");
    expect(translatePasswordUpdateError("Password is too weak")).toContain("ضعیف");
    expect(translatePasswordUpdateError("session expired")).toContain("منقضی");
    expect(translatePasswordUpdateError("something else")).toContain("ناموفق");
  });
});

describe("مسیرهای عمومی بازیابی رمز", () => {
  it("صفحه‌های فراموشی و تغییر رمز بدون ورود قابل دسترسی‌اند", () => {
    expect(isPublicPath("/forgot-password")).toBe(true);
    expect(isPublicPath("/reset-password")).toBe(true);
    expect(isPublicPath("/login")).toBe(true);
    expect(isPublicPath("/auth/callback")).toBe(true);
    expect(isPublicPath("/orders")).toBe(false);
  });
});
