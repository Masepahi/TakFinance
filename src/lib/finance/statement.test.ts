import { describe, expect, it } from "vitest";
import { buildStatement } from "./statement";

describe("صورت مالی — بدون دوباره‌شماری خرید", () => {
  it("سود خالص از فروش منهای COGS و ضایعات و هزینه‌های عملیاتی", () => {
    const s = buildStatement({
      netSales: 1000000,
      cogs: 300000,
      wasteCost: 20000,
      fixedExpenses: 200000,
      variableExpenses: 100000,
      purchasesNet: 500000,
      purchasesReturns: 50000,
    });
    expect(s.grossProfit).toBe(680000); // 1000000 - 300000 - 20000
    expect(s.operatingExpenses).toBe(300000);
    expect(s.netProfit).toBe(380000);
  });

  it("خرید هرگز وارد هزینه عملیاتی یا سود نمی‌شود (بدون دوباره‌شماری)", () => {
    const base = {
      netSales: 1000000,
      cogs: 300000,
      wasteCost: 0,
      fixedExpenses: 100000,
      variableExpenses: 0,
      purchasesNet: 999999,
      purchasesReturns: 0,
    };
    const withPurchase = buildStatement(base);
    const withoutPurchase = buildStatement({ ...base, purchasesNet: 0 });
    // سود خالص در دو حالت یکسان است؛ خرید فقط در cashOutflow اثر دارد
    expect(withPurchase.netProfit).toBe(withoutPurchase.netProfit);
    expect(withPurchase.operatingExpenses).toBe(withoutPurchase.operatingExpenses);
    expect(withPurchase.cashOutflow).toBeGreaterThan(withoutPurchase.cashOutflow);
  });

  it("مرجوعی خرید به جمع کل خرید برمی‌گردد و خالص را کم نمی‌کند (نام‌گذاری درست)", () => {
    const s = buildStatement({
      netSales: 0, cogs: 0, wasteCost: 0, fixedExpenses: 0, variableExpenses: 0,
      purchasesNet: 400000,
      purchasesReturns: 100000,
    });
    expect(s.purchasesGross).toBe(500000);
    expect(s.cashOutflow).toBe(400000);
  });

  it("ورودی نامعتبر/منفی خنثی می‌شود", () => {
    const s = buildStatement({
      netSales: Number.NaN,
      cogs: Number.NaN,
      wasteCost: -5,
      fixedExpenses: Number.POSITIVE_INFINITY,
      variableExpenses: -100,
      purchasesNet: -50,
      purchasesReturns: -10,
    });
    expect(Number.isFinite(s.netProfit)).toBe(true);
    expect(s.purchasesGross).toBe(0);
    expect(s.cashOutflow).toBe(0);
  });

  it("دوره زیان‌ده: سود خالص منفی", () => {
    const s = buildStatement({
      netSales: 100000, cogs: 80000, wasteCost: 5000,
      fixedExpenses: 30000, variableExpenses: 10000,
      purchasesNet: 0, purchasesReturns: 0,
    });
    expect(s.netProfit).toBe(-25000);
  });
});
