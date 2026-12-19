import { describe, expect, it } from "vitest";
import {
  EXPENSE_CATEGORIES,
  EXPENSE_KIND_LABELS,
  expenseCategoryLabel,
  expenseCategoryOptions,
  isExpenseCategoryCode,
  isExpenseKind,
} from "./categories";

describe("دسته‌بندی هزینه‌ها — ثابت و متغیر", () => {
  it("فقط اجاره و حقوق جزو هزینه ثابت‌اند", () => {
    const fixed = EXPENSE_CATEGORIES.filter((c) => c.kind === "fixed").map((c) => c.code);
    expect(fixed.sort()).toEqual(["rent", "salary"]);
  });

  it("دسته‌های متغیر طبق خواسته کامل‌اند", () => {
    const variable = EXPENSE_CATEGORIES.filter((c) => c.kind === "variable").map((c) => c.code);
    expect(variable).toContain("materials");
    expect(variable).toContain("operating");
    expect(variable).toContain("utilities");
    expect(variable).toContain("repair");
    expect(variable).toContain("ads");
    expect(variable).toContain("supplies");
    expect(variable).toContain("capital");
    expect(variable).toContain("other");
  });

  it("کدها و نام‌ها یکتا و غیرخالی‌اند", () => {
    const codes = EXPENSE_CATEGORIES.map((c) => c.code);
    const names = EXPENSE_CATEGORIES.map((c) => c.name);
    expect(new Set(codes).size).toBe(codes.length);
    expect(new Set(names).size).toBe(names.length);
    for (const c of EXPENSE_CATEGORIES) {
      expect(c.code.trim()).not.toBe("");
      expect(c.name.trim()).not.toBe("");
    }
  });

  it("کدهای قدیمی (تاریخی) حفظ شده‌اند تا رکوردهای قبلی خراب نشوند", () => {
    for (const legacy of ["rent", "salary", "utilities", "internet", "repair", "other"]) {
      expect(isExpenseCategoryCode(legacy), legacy).toBe(true);
    }
  });

  it("گزینه‌های فرم بر اساس نوع هزینه فیلتر می‌شوند", () => {
    expect(expenseCategoryOptions("fixed").map((c) => c.code)).toEqual(["rent", "salary"]);
    expect(expenseCategoryOptions("variable").length).toBeGreaterThanOrEqual(8);
    for (const c of expenseCategoryOptions("fixed")) expect(c.kind).toBe("fixed");
  });

  it("برچسب نمایشی و اعتبارسنجی‌ها", () => {
    expect(expenseCategoryLabel("rent")).toBe("اجاره");
    expect(expenseCategoryLabel("materials")).toBe("مواد اولیه");
    expect(expenseCategoryLabel("unknown-code")).toBeNull();
    expect(expenseCategoryLabel(null)).toBeNull();
    expect(isExpenseKind("fixed")).toBe(true);
    expect(isExpenseKind("variable")).toBe(true);
    expect(isExpenseKind("other")).toBe(false);
    expect(EXPENSE_KIND_LABELS.fixed).toBe("هزینه ثابت");
    expect(EXPENSE_KIND_LABELS.variable).toBe("هزینه متغیر");
    expect(isExpenseCategoryCode("rent")).toBe(true);
    expect(isExpenseCategoryCode("nope")).toBe(false);
    expect(isExpenseCategoryCode(42)).toBe(false);
  });
});
