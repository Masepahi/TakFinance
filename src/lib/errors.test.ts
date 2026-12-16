import { describe, expect, it } from "vitest";
import { friendlyError } from "./errors";

describe("تبدیل خطاهای فنی به پیام کاربرپسند", () => {
  it("پیام‌های فارسی کوتاه سرویس را حفظ می‌کند", () => {
    expect(friendlyError("موجودی کافی نیست: شیر", "خطا")).toBe("موجودی کافی نیست: شیر");
  });

  it("خطاهای انگلیسی و کدهای فنی را با پیام جایگزین عوض می‌کند", () => {
    expect(friendlyError('permission denied for table orders', "ثبت سفارش ناموفق بود.")).toBe("ثبت سفارش ناموفق بود.");
    expect(friendlyError("PGRST202: Could not find the function", "خطای پایگاه داده")).toBe("خطای پایگاه داده");
    expect(friendlyError("duplicate key value violates unique constraint", "تکراری است")).toBe("تکراری است");
  });

  it("پیام خالی یا ناموجود را به جایگزین تبدیل می‌کند", () => {
    expect(friendlyError("", "نامشخص")).toBe("نامشخص");
    expect(friendlyError(null, "نامشخص")).toBe("نامشخص");
  });
});
