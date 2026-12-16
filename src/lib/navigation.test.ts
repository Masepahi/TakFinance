import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  MODULE_COUNT,
  STAFF_ALLOWED_HREFS,
  allNavItems,
  canRoleAccessHref,
  moduleNavItems,
  navGroups,
  primaryMobileNavItems,
  primaryMobileNavItemsFor,
  requireNavItem,
  visibleNavGroups,
} from "./navigation";
import { roadmap, STATUS_LABELS } from "./roadmap";

/** آیا فایل صفحه مربوط به یک مسیر وجود دارد؟ */
function pageExists(href: string): boolean {
  const dir = href === "/" ? "src/app/(app)" : `src/app/(app)${href}`;
  return existsSync(path.join(process.cwd(), dir, "page.tsx"));
}

describe("ناوبری — یکپارچگی با صفحه‌های واقعی", () => {
  it("۱۳ ماژول اصلی داریم (طبق سند پروژه)", () => {
    expect(MODULE_COUNT).toBe(13);
    expect(moduleNavItems).toHaveLength(13);
  });

  it("برای هر آیتم ناوبری یک صفحه واقعی وجود دارد", () => {
    for (const item of allNavItems) {
      expect(pageExists(item.href), `صفحه برای ${item.href} وجود ندارد`).toBe(true);
    }
  });

  it("مسیرها یکتا هستند", () => {
    const hrefs = allNavItems.map((item) => item.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });

  it("requireNavItem برای همه مسیرها کار می‌کند و برای مسیر نادرست خطا می‌دهد", () => {
    expect(requireNavItem("/orders").label).toBe("ثبت سفارش");
    expect(() => requireNavItem("/does-not-exist")).toThrow();
  });

  it("هر گروه منو حداقل یک آیتم و عنوان فارسی دارد", () => {
    expect(navGroups.length).toBeGreaterThanOrEqual(3);
    for (const group of navGroups) {
      expect(group.title.trim()).not.toBe("");
      expect(group.items.length).toBeGreaterThan(0);
    }
  });

  it("داده‌های هر ماژول کامل است", () => {
    for (const item of allNavItems) {
      expect(item.label.trim(), item.href).not.toBe("");
      expect(item.shortLabel.trim(), item.href).not.toBe("");
      expect(item.description.trim(), item.href).not.toBe("");
      expect(item.highlights.length, item.href).toBeGreaterThanOrEqual(3);
      // آیکون‌های lucide در این نسخه می‌توانند شیء (forwardRef) یا تابع باشند
      expect(
        typeof item.icon === "function" || typeof item.icon === "object",
        item.href,
      ).toBe(true);
      expect(item.icon, item.href).toBeTruthy();
      expect(item.milestone, item.href).toMatch(/^M[0-8]$/);
    }
  });
});

describe("ناوبری — نوار پایین موبایل", () => {
  it("چهار مقصد پرکاربرد و متمایز دارد", () => {
    expect(primaryMobileNavItems).toHaveLength(4);
    const hrefs = primaryMobileNavItems.map((item) => item.href);
    expect(new Set(hrefs).size).toBe(4);
  });

  it("مقصدهای نوار پاییت باید در فهرست کامل باشند", () => {
    for (const item of primaryMobileNavItems) {
      expect(allNavItems).toContainEqual(item);
    }
  });

  it("برچسب کوتاه موبایل از برچسب کامل کوتاه‌تر است", () => {
    for (const item of primaryMobileNavItems) {
      expect(item.shortLabel.length).toBeLessThanOrEqual(item.label.length);
    }
  });
});

describe("نقشه راه پروژه", () => {
  it("مراحل M0 تا M8 را به ترتیب پوشش می‌دهد", () => {
    expect(roadmap.map((m) => m.id)).toEqual([
      "M0",
      "M1",
      "M2",
      "M3",
      "M4",
      "M5",
      "M6",
      "M7",
      "M8",
    ]);
  });

  it("دقیقاً دو مرحله انجام‌شده (M0 و M1) و یک مرحله بعدی داریم", () => {
    expect(roadmap.filter((m) => m.status === "done")).toHaveLength(2);
    expect(roadmap.filter((m) => m.status === "next")).toHaveLength(1);
    expect(roadmap[0].status).toBe("done");
    expect(roadmap[1].status).toBe("done");
    expect(roadmap[2].status).toBe("next");
  });

  it("برچسب هر وضعیت فارسی است", () => {
    expect(STATUS_LABELS.done).toBe("انجام شده");
    expect(STATUS_LABELS.next).toBe("مرحله بعدی");
    expect(STATUS_LABELS.planned).toBe("در نوبت");
  });

  it("هر مرحله خلاصه فارسی دارد", () => {
    for (const milestone of roadmap) {
      expect(milestone.summary.trim().length).toBeGreaterThan(10);
    }
  });
});

describe("ناوبری — محدودسازی بر اساس نقش", () => {
  it("مدیر همه ۱۴ آیتم منو را می‌بیند", () => {
    const adminItems = visibleNavGroups("admin").flatMap((g) => g.items);
    expect(adminItems).toHaveLength(allNavItems.length);
  });

  it("کارمند فقط «ثبت سفارش» و «خرید و تأمین‌کنندگان» را می‌بیند", () => {
    const staffItems = visibleNavGroups("staff").flatMap((g) => g.items);
    expect(staffItems.map((item) => item.href).sort()).toEqual(
      [...STAFF_ALLOWED_HREFS].sort(),
    );
  });

  it("کارمند به هیچ ماژول دیگری دسترسی ندارد", () => {
    for (const href of [
      "/",
      "/inventory",
      "/waste",
      "/products",
      "/recipes",
      "/expenses",
      "/analytics",
      "/break-even",
      "/backups",
      "/users",
      "/settings",
      "/health",
    ]) {
      expect(canRoleAccessHref("staff", href), href).toBe(false);
    }
  });

  it("مدیر به همه مسیرهای منو دسترسی دارد", () => {
    for (const item of allNavItems) {
      expect(canRoleAccessHref("admin", item.href), item.href).toBe(true);
    }
  });

  it("حالت بدون پیکربندی (null) همه منو را نشان می‌دهد و مهمان (guest) هیچ‌چیز", () => {
    expect(
      visibleNavGroups(null).flatMap((g) => g.items).length,
    ).toBe(allNavItems.length);
    expect(visibleNavGroups("guest")).toEqual([]);
  });

  it("نوار پایین موبایل برای کارمند دو مقصد سفارش و خرید دارد", () => {
    expect(primaryMobileNavItemsFor("admin").map((i) => i.href)).toEqual([
      "/",
      "/orders",
      "/inventory",
      "/analytics",
    ]);
    expect(primaryMobileNavItemsFor("staff").map((i) => i.href)).toEqual([
      "/orders",
      "/purchases",
    ]);
    expect(primaryMobileNavItemsFor("guest")).toEqual([]);
    expect(primaryMobileNavItemsFor(null)).toEqual(primaryMobileNavItems);
  });

  it("همه گروه‌های منوی کارمند حداقل یک آیتم نمایش‌دادنی دارند", () => {
    for (const group of visibleNavGroups("staff")) {
      expect(group.items.length).toBeGreaterThan(0);
    }
  });
});

describe("وضعیت پیاده‌سازی", () => {
  it("در پایان M1 صفحه‌های کاربران، تنظیمات و سلامت سیستم آماده‌اند", () => {
    const ready = allNavItems.filter((item) => item.status === "ready");
    expect(ready.map((item) => item.href)).toEqual([
      "/users",
      "/settings",
      "/health",
    ]);
  });

  it("صفحه‌های آماده واقعی هستند، نه جای‌نگهدار", () => {
    for (const item of allNavItems.filter((entry) => entry.status === "ready")) {
      expect(item.highlights.length, item.href).toBeGreaterThanOrEqual(3);
    }
  });

  it("صفحه داشبورد هنوز در مرحله M6 است", () => {
    expect(requireNavItem("/").milestone).toBe("M6");
  });
});
