import { describe, expect, it } from "vitest";
import { toEnDigits, toFaDigits, pad2 } from "./digits";
import {
  formatDecimal,
  formatNumber,
  formatPercent,
  formatToman,
  toPersianNumber,
} from "./numbers";

describe("تبدیل ارقام", () => {
  it("لاتین به فارسی", () => {
    expect(toFaDigits("1405")).toBe("۱۴۰۵");
    expect(toFaDigits(2026)).toBe("۲۰۲۶");
    expect(toFaDigits("0123456789")).toBe("۰۱۲۳۴۵۶۷۸۹");
  });

  it("فارسی و عربی به لاتین", () => {
    expect(toEnDigits("۱۴۰۵")).toBe("1405");
    expect(toEnDigits("١٤٠٥")).toBe("1405");
    expect(toEnDigits("۱۴۰۵/۰۹/۲۵")).toBe("1405/09/25");
  });

  it("بازگشت دوباره بی‌تغییر است", () => {
    const raw = "1405/09/25";
    expect(toEnDigits(toFaDigits(raw))).toBe(raw);
  });

  it("pad2 اعداد را دو رقمی می‌کند", () => {
    expect(pad2(5)).toBe("05");
    expect(pad2(12)).toBe("12");
    expect(pad2(0)).toBe("00");
  });
});

describe("قالب‌بندی اعداد و مبالغ", () => {
  it("جداسازی هزارگان با ارقام فارسی", () => {
    expect(formatNumber(1250000)).toBe("۱٬۲۵۰٬۰۰۰");
    expect(formatNumber(0)).toBe("۰");
    expect(formatNumber(999)).toBe("۹۹۹");
  });

  it("جداسازی هزارگان با ارقام لاتین", () => {
    expect(formatNumber(1250000, { digits: "en" })).toBe("1,250,000");
  });

  it("اعداد غیرممکن را با خط تیره نشان می‌دهد", () => {
    expect(formatNumber(Number.NaN)).toBe("—");
    expect(formatNumber(Number.POSITIVE_INFINITY)).toBe("—");
    expect(formatPercent(Number.NaN)).toBe("—");
    expect(formatDecimal(Number.NaN)).toBe("—");
  });

  it("مبالغ به تومان", () => {
    expect(formatToman(125000)).toBe("۱۲۵٬۰۰۰ تومان");
    expect(formatToman(125000, { digits: "en" })).toBe("125,000 تومان");
    expect(formatToman(125000, { showUnit: false })).toBe("۱۲۵٬۰۰۰");
  });

  it("درصد", () => {
    expect(formatPercent(0.234)).toBe("۲۳٫۴٪");
    expect(formatPercent(1)).toBe("۱۰۰٪");
    expect(formatPercent(0, { digits: "en" })).toBe("0%");
  });

  it("اعداد اعشاری برای بهای تمام‌شده", () => {
    expect(formatDecimal(1234.5678)).toBe("۱٬۲۳۴٫۵۷");
    expect(formatDecimal(1234.5678, { digits: "en" })).toBe("1,234.57");
  });

  it("toPersianNumber همان toFaDigits است", () => {
    expect(toPersianNumber(42)).toBe("۴۲");
  });

  it("منفی‌ها هم درست نمایش داده می‌شوند", () => {
    expect(formatNumber(-1250, { digits: "en" })).toBe("-1,250");
    expect(formatToman(-1250, { digits: "en" })).toBe("-1,250 تومان");
  });
});
