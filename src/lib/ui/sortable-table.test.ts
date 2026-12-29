import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  compareSortValues,
  sortRowsBy,
  type SortableRow,
} from "@/components/ui/sortable-table";

/** همه فایل‌های سورس زیر src (برای بررسی یکپارچگی جدول‌ها) */
function listSourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...listSourceFiles(full));
    else if (/\.(ts|tsx)$/.test(entry) && !entry.endsWith(".test.ts")) out.push(full);
  }
  return out;
}

describe("مرتب‌سازی جدول — منطق خالص", () => {
  it("اعداد به‌صورت عددی مقایسه می‌شوند (نه رشته)", () => {
    expect(compareSortValues(9, 10)).toBeLessThan(0);
    expect(compareSortValues(100, 20)).toBeGreaterThan(0);
    expect(compareSortValues(5, 5)).toBe(0);
    // اگر رشته بود: "9" > "10" اشتباه بود
    expect(compareSortValues("9", "10")).toBeGreaterThan(0);
  });

  it("متن‌های فارسی با ترتیب الفبای فارسی مرتب می‌شوند", () => {
    const names = ["قهوه", "بستنی", "پایه"];
    const sorted = [...names].sort((a, b) => compareSortValues(a, b));
    expect(sorted).toEqual(["بستنی", "پایه", "قهوه"]);
  });

  it("تاریخ‌های ISO (میلادی/زمان‌دار) به‌صورت متنی درست مقایسه می‌شوند", () => {
    expect(compareSortValues("2026-12-19", "2026-12-21")).toBeLessThan(0);
    expect(compareSortValues("2026-12-21T10:00:00Z", "2026-12-21T09:00:00Z")).toBeGreaterThan(0);
    expect(compareSortValues("1405-10-01", "1405-09-29")).toBeGreaterThan(0);
  });

  it("null/undefined/خالی در ابتدای فهرست قرار می‌گیرند", () => {
    expect(compareSortValues(null, "x")).toBeLessThan(0);
    expect(compareSortValues(undefined, 5)).toBeLessThan(0);
    expect(compareSortValues(null, null)).toBe(0);
  });

  it("sortRowsBy صعودی/نزولی مرتب می‌کند و آرایه اصلی را تغییر نمی‌دهد", () => {
    const rows: SortableRow[] = [
      { key: "a", sort: { qty: 5, name: "قهوه" }, cells: [] },
      { key: "b", sort: { qty: 12, name: "بستنی" }, cells: [] },
      { key: "c", sort: { qty: 9, name: "پایه" }, cells: [] },
    ];
    const originalOrder = rows.map((r) => r.key);

    const asc = sortRowsBy(rows, "qty", 1);
    expect(asc.map((r) => r.key)).toEqual(["a", "c", "b"]);

    const desc = sortRowsBy(rows, "qty", -1);
    expect(desc.map((r) => r.key)).toEqual(["b", "c", "a"]);

    const byName = sortRowsBy(rows, "name", 1);
    expect(byName.map((r) => r.key)).toEqual(["b", "c", "a"]); // بستنی، پایه، قهوه

    expect(rows.map((r) => r.key)).toEqual(originalOrder); // بدون تغییر آرایه اصلی
  });

  it("ستون‌های بدون مقدار (null) در مرتب‌سازی مخلوط امن می‌مانند", () => {
    const rows: SortableRow[] = [
      { key: "a", sort: { cost: null }, cells: [] },
      { key: "b", sort: { cost: 100 }, cells: [] },
      { key: "c", sort: { cost: 50 }, cells: [] },
    ];
    expect(sortRowsBy(rows, "cost", 1).map((r) => r.key)).toEqual(["a", "c", "b"]);
  });
});

describe("مرتب‌سازی جدول — قرارداد کامپوننت و پوشش صفحات", () => {
  const component = readFileSync(
    path.join(process.cwd(), "src/components/ui/sortable-table.tsx"),
    "utf8",
  );

  it("کامپوننت سرستون‌های کلیک‌خور با aria-sort و نشانگر صعودی/نزولی دارد", () => {
    expect(component).toContain('aria-sort=');
    expect(component).toContain("ascending");
    expect(component).toContain("descending");
    expect(component).toContain("ChevronsUpDown");
    expect(component).toContain("ChevronUp");
    expect(component).toContain("ChevronDown");
    expect(component).toContain("current?.key === key");
    expect(component).toContain("useState");
    expect(component).toContain("noSort");
    expect(component).toContain("مرتب‌سازی بر اساس");
  });

  it("هیچ جدول خام دیگری در برنامه وجود ندارد؛ همه از SortableTable استفاده می‌کنند", () => {
    const files = listSourceFiles(path.join(process.cwd(), "src"));
    const withRawTable = files
      .filter((f) => readFileSync(f, "utf8").includes("<table"))
      .map((f) => path.relative(process.cwd(), f).replace(/\\/g, "/"));
    expect(withRawTable).toEqual(["src/components/ui/sortable-table.tsx"]);

    const pagesUsingSortable = [
      // فهرست موجودی انبار به‌درخواست محصول به لیست کارتی تبدیل شد (بجای جدول)
      "src/app/(app)/inventory/page.tsx",
      "src/app/(app)/ingredients/ingredients-list.tsx",
      "src/app/(app)/purchases/page.tsx",
      "src/app/(app)/expenses/page.tsx",
      "src/app/(app)/finance/page.tsx",
      "src/app/(app)/waste/page.tsx",
      "src/app/(app)/products/page.tsx",
      "src/app/(app)/recipes/page.tsx",
      "src/app/(app)/analytics/page.tsx",
      "src/app/(app)/break-even/page.tsx",
      "src/app/(app)/users/users-content.tsx",
      "src/app/(app)/backups/page.tsx",
      "src/app/(app)/backups/[id]/page.tsx",
    ];
    for (const file of pagesUsingSortable) {
      const source = readFileSync(path.join(process.cwd(), file), "utf8");
      expect(source, file).toContain("SortableTable");
      expect(source, file).toContain("columns={[");
      expect(source, file).toContain("rows={");
    }
  });

  it("ستون‌های عملیاتی/جزئیات مرتب نمی‌شوند ولی بقیه ستون‌ها کلیک‌خورند", () => {
    const purchases = readFileSync(
      path.join(process.cwd(), "src/app/(app)/purchases/page.tsx"),
      "utf8",
    );
    expect(purchases).toContain('label: "عملیات", noSort: true');
    expect(purchases).toContain('key: "total"');
    const expenses = readFileSync(
      path.join(process.cwd(), "src/app/(app)/expenses/page.tsx"),
      "utf8",
    );
    expect(expenses).toContain('label: "عملیات", noSort: true');
    expect(expenses).toContain('key: "amount"');
  });

  it("مقادیر مرتب‌سازی/وضعیت خام (عدد/تاریخ) هستند نه متن فرمت‌شده", () => {
    const inventory = readFileSync(
      path.join(process.cwd(), "src/app/(app)/inventory/inventory-list.tsx"),
      "utf8",
    );
    // وضعیت با مقایسه عدد واقعی (بجای جدول، لیست کارتی) — عدد واقعی، نه «۱٬۲۳۴ تومان»
    expect(inventory).toContain("r.qty <= 0");
    expect(inventory).toContain("r.threshold > 0 && r.qty <= r.threshold");
    const analytics = readFileSync(
      path.join(process.cwd(), "src/app/(app)/analytics/page.tsx"),
      "utf8",
    );
    expect(analytics).toContain("revenue: p.revenue");
    expect(analytics).toContain("diff,");
  });
});
