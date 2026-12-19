import { describe, expect, it } from "vitest";
import {
  formatJalaliInput,
  gregorianKeyToJalaliInput,
  jalaliInputToGregorianKey,
  parseJalaliInput,
  todayJalaliInput,
} from "./jalali-form";

describe("ورودی تاریخ شمسی — پارس و تبدیل", () => {
  it("ورودی استاندارد را می‌پذیرد", () => {
    expect(parseJalaliInput("1405/09/26")).toEqual({ jy: 1405, jm: 9, jd: 26 });
    expect(jalaliInputToGregorianKey("1405/09/26")).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("ارقام فارسی، جداکننده - و . و فاصله اضافه را می‌پذیرد", () => {
    expect(parseJalaliInput("۱۴۰۵/۰۹/۲۶")).toEqual({ jy: 1405, jm: 9, jd: 26 });
    expect(parseJalaliInput("1405-9-26")).toEqual({ jy: 1405, jm: 9, jd: 26 });
    expect(parseJalaliInput(" 1405.09.26 ")).toEqual({ jy: 1405, jm: 9, jd: 26 });
  });

  it("ورودی نامعتبر رد می‌شود (ماه/روز خارج از محدوده، متن، خالی)", () => {
    expect(parseJalaliInput("1405/13/01")).toBeNull();
    expect(parseJalaliInput("1405/01/32")).toBeNull();
    expect(parseJalaliInput("1405/07/31")).toBeNull(); // مهر ۳۰ روزه
    expect(parseJalaliInput("abc")).toBeNull();
    expect(parseJalaliInput("")).toBeNull();
    expect(parseJalaliInput(null)).toBeNull();
    expect(parseJalaliInput(14050926)).toBeNull();
  });

  it("سال غیرمنطقی رد می‌شود", () => {
    expect(parseJalaliInput("100/01/01")).toBeNull();
    expect(parseJalaliInput("9999/01/01")).toBeNull();
  });

  it("گردش کامل شمسی ↔ میلادی برای امروز یکسان است", () => {
    const now = new Date();
    const input = todayJalaliInput(now);
    const key = jalaliInputToGregorianKey(input);
    expect(key).not.toBeNull();
    expect(gregorianKeyToJalaliInput(key!)).toBe(input);
  });

  it("تبدیل کلید میلادی به ورودی شمسی", () => {
    expect(gregorianKeyToJalaliInput("2026-12-19")).toBe("1405/09/28");
    expect(gregorianKeyToJalaliInput("bad-key")).toBeNull();
  });

  it("فرمت نمایشی با صفر پیش‌فرض ماه و روز", () => {
    expect(formatJalaliInput({ jy: 1405, jm: 1, jd: 5 })).toBe("1405/01/05");
  });
});
