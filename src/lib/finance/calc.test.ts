import { describe, expect, it } from "vitest";
import { computeBreakEven, grossMarginPercent, wastePercent, weightedAverageCost } from "./calc";

describe("محاسبات مالی — سر به سر با آمیخته فروش", () => {
  it("درآمد و بهای مواد و حاشیه مشارکت را درست جمع می‌زند", () => {
    const r = computeBreakEven(
      [
        { name: "الف", price: 100000, unitCost: 40000, quantity: 6 },
        { name: "ب", price: 50000, unitCost: 30000, quantity: 4 },
      ],
      200000,
    );
    expect(r.revenue).toBe(800000);
    expect(r.cogs).toBe(360000);
    expect(r.contribution).toBe(440000);
    // نسبت حاشیه وزنی = 440000 / 800000 = 0.55
    expect(r.weightedCmRatio).toBeCloseTo(0.55, 6);
    expect(r.breakEvenRevenue).toBeCloseTo(200000 / 0.55, 2);
    // حاشیه موزون هر قلم بر اساس آمیخته تعدادی: (6*60000 + 4*20000)/10 = 44000
    expect(r.weightedUnitContribution).toBeCloseTo(44000, 6);
    expect(r.breakEvenItems).toBeCloseTo(200000 / 44000, 6);
    expect(r.achievable).toBe(true);
    expect(r.marginOfSafetyPercent).toBeGreaterThan(0);
  });

  it("با میانگین ساده اشتباه نمی‌شود (آمیخته فروش اثر دارد)", () => {
    // دو محصول با نسبت حاشیه متفاوت: وزن بر اساس فروش/تعداد
    const r = computeBreakEven(
      [
        { name: "پرسود", price: 200000, unitCost: 50000, quantity: 1 },
        { name: "کم‌سود", price: 100000, unitCost: 90000, quantity: 9 },
      ],
      110000,
    );
    // نسبت حاشیه وزنی درآمدی = (150000 + 90000) / 1100000 = 0.21818...
    expect(r.weightedCmRatio).toBeCloseTo(240000 / 1100000, 6);
    // میانگین ساده دو نسبت (0.75 و 0.10) می‌شد 0.425 که درست نیست
    expect(r.weightedCmRatio).toBeLessThan(0.3);
    // حاشیه موزون هر قلم = (1*150000 + 9*10000)/10 = 24000
    expect(r.weightedUnitContribution).toBeCloseTo(24000, 6);
  });

  it("بدون فروش یا با حاشیه غیرمثبت نقطه سر به سر قابل محاسبه نیست", () => {
    const empty = computeBreakEven([], 100000);
    expect(empty.achievable).toBe(false);
    expect(empty.breakEvenRevenue).toBeNull();

    const negative = computeBreakEven([{ name: "زیان‌ده", price: 50000, unitCost: 70000, quantity: 10 }], 100000);
    expect(negative.achievable).toBe(false);
    expect(negative.breakEvenRevenue).toBeNull();
  });

  it("هزینه ثابت صفر یعنی درآمد سر به سر صفر", () => {
    const r = computeBreakEven([{ name: "الف", price: 100000, unitCost: 40000, quantity: 2 }], 0);
    expect(r.breakEvenRevenue).toBe(0);
    expect(r.breakEvenItems).toBe(0);
  });
});

describe("محاسبات مالی — ابزارهای کمکی", () => {
  it("میانگین موزون بهای خرید همان فرمول پایگاه داده است", () => {
    // موجودی ۱۰ کیلو به میانگین ۱۰۰ + خرید ۳۰ کیلو به ۱۲۰ => (۱۰۰۰+۳۶۰۰)/۴۰ = ۱۱۵
    expect(weightedAverageCost(10, 100, 30, 120)).toBeCloseTo(115, 6);
    expect(weightedAverageCost(0, 0, 5, 200)).toBeCloseTo(200, 6);
  });

  it("درصد حاشیه سود و درصد پرت", () => {
    expect(grossMarginPercent(100000, 40000)).toBeCloseTo(60, 6);
    expect(grossMarginPercent(0, 40000)).toBeNull();
    expect(wastePercent(10, 90)).toBeCloseTo(10, 6);
    expect(wastePercent(0, 0)).toBe(0);
  });
});
