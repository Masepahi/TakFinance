import { describe, expect, it } from "vitest";
import { csvWithBom, isBackupTable, toCsv, UTF8_BOM } from "./csv";
import { parseNumberInput } from "@/lib/format/parse";
import { isValidDayKey, shiftDayKey, tehranDayBounds, tehranTodayKey, tehranRangeBounds } from "@/lib/date/range";
import { parseBackupJson, summarizeBackup } from "./backup";

describe("خروجی CSV سازگار با اکسل", () => {
  it("ستون‌های فارسی و نقل‌قول‌های داخل مقدار را درست escape می‌کند", () => {
    const csv = toCsv([{ نام: "قهوه، \"ویژه\"", مقدار: 12500 }], ["نام", "مقدار"]);
    expect(csv).toBe('نام,مقدار\r\n"قهوه، ""ویژه""",12500');
  });

  it("BOM یونیکد برای نمایش فارسی در اکسل اضافه می‌شود", () => {
    const csv = csvWithBom([{ a: "سلام" }]);
    expect(csv.startsWith(UTF8_BOM)).toBe(true);
    expect(csv).toContain("سلام");
  });

  it("فرمول‌های اکسل خنثی می‌شوند", () => {
    const csv = toCsv([{ a: "=1+1" }]);
    expect(csv).toContain("'=1+1");
  });
});

describe("ابزار پارس ورودی و تاریخ", () => {
  it("اعداد فارسی و جداکننده هزارگان را می‌پذیرد", () => {
    expect(parseNumberInput("۱۲۵٬۰۰۰")).toBe(125000);
    expect(parseNumberInput("1,250.5")).toBe(1250.5);
    expect(parseNumberInput("")).toBeNaN();
    expect(parseNumberInput("abc")).toBeNaN();
  });

  it("مرز روز تهران درست محاسبه می‌شود", () => {
    const { start, end } = tehranDayBounds("2026-12-16");
    expect(start.toISOString()).toBe("2026-12-15T20:30:00.000Z");
    expect(end.toISOString()).toBe("2026-12-16T20:30:00.000Z");
    expect(tehranTodayKey(new Date("2026-12-16T20:30:00Z"))).toBe("2026-12-17");
    expect(shiftDayKey("2026-12-30", 2)).toBe("2027-01-01");
    expect(isValidDayKey("2026-02-30")).toBe(false);
    expect(isValidDayKey("2026-12-16")).toBe(true);
    const range = tehranRangeBounds("2026-12-16", "2026-12-16");
    expect(range.days).toBe(1);
    expect(range.end.getTime() - range.start.getTime()).toBe(24 * 3600 * 1000);
  });
});

describe("ساختار پشتیبان و خلاصه بایگانی", () => {
  it("فقط جدول‌های شناخته‌شده مجازند", () => {
    expect(isBackupTable("orders")).toBe(true);
    expect(isBackupTable("users")).toBe(false);
  });

  it("فایل نامعتبر شناسایی می‌شود", () => {
    expect(parseBackupJson("not json")).toBeNull();
    expect(parseBackupJson(JSON.stringify({ data: {} }))).toBeNull();
  });

  it("خلاصه بایگانی از داده‌های ذخیره‌شده محاسبه می‌شود", () => {
    const payload = {
      meta: { createdAt: "2026-12-16T10:00:00.000Z", appVersion: "1.0.0", tables: {} },
      data: {
        orders: [
          { id: "o1", status: "paid", total: 100000, placed_at: "2026-12-16T10:00:00.000Z" },
          { id: "o2", status: "open", total: 50000, placed_at: "2026-12-16T11:00:00.000Z" },
        ],
        order_items: [
          { order_id: "o1", product_id: "p1", product_name: "قهوه", quantity: 2, unit_price: 50000, unit_cost: 20000 },
          { order_id: "o2", product_name: "چای", quantity: 1, unit_price: 50000, unit_cost: 10000 },
        ],
        waste_records: [{ estimated_cost: 5000 }],
        expenses: [{ amount: 15000 }],
      },
    };
    const parsed = parseBackupJson(JSON.stringify(payload));
    expect(parsed).not.toBeNull();
    const s = summarizeBackup(parsed!);
    expect(s.ordersCount).toBe(1);
    expect(s.netSales).toBe(100000);
    expect(s.cogs).toBe(40000);
    expect(s.wasteCost).toBe(5000);
    expect(s.grossProfit).toBe(55000);
    expect(s.netProfit).toBe(40000);
    expect(s.daily).toHaveLength(1);
    expect(s.topProducts[0].name).toBe("قهوه");
  });
});
