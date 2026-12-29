import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  MODULE_COUNT,
  STAFF_ALLOWED_HREFS,
  activeGroupTitle,
  allNavItems,
  canRoleAccessHref,
  dashboardNavItem,
  moduleNavItems,
  navGroups,
  primaryMobileNavItems,
  primaryMobileNavItemsFor,
  requireNavItem,
  resolveOpenGroups,
  visibleNavGroups,
} from "./navigation";
import { roadmap, STATUS_LABELS } from "./roadmap";

/** آیا فایل صفحه مربوط به یک مسیر وجود دارد؟ */
function pageExists(href: string): boolean {
  const dir = href === "/" ? "src/app/(app)" : `src/app/(app)${href}`;
  return existsSync(path.join(process.cwd(), dir, "page.tsx"));
}

describe("ناوبری — یکپارچگی با صفحه‌های واقعی", () => {
  it("۱۷ ماژول اصلی داریم (۱۶ قبلی + صفحه اختصاصی سفارش‌های اخیر)", () => {
    expect(MODULE_COUNT).toBe(17);
    expect(moduleNavItems).toHaveLength(17);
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

  it("مراحل M0 تا M7 انجام شده و M8 مرحله بعدی است", () => {
    expect(roadmap.filter((m) => m.status === "done")).toHaveLength(8);
    expect(roadmap.filter((m) => m.status === "next")).toHaveLength(1);
    expect(roadmap[7].status).toBe("done");
    expect(roadmap[8].status).toBe("next");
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
  it("مدیر همه ۱۵ آیتم گروه‌بندی‌شده را می‌بیند (داشبورد مستقل است)", () => {
    const adminItems = visibleNavGroups("admin").flatMap((g) => g.items);
    expect(adminItems).toHaveLength(allNavItems.length - 1);
    expect(allNavItems[0].href).toBe("/");
  });

  it("کارمند فقط «ثبت سفارش» و «خرید» را می‌بیند", () => {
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
      "/ingredients",
      "/categories",
      "/expenses",
      "/finance",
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

  it("حالت بدون پیکربندی (null) همه گروه‌ها را نشان می‌دهد و مهمان (guest) هیچ‌چیز", () => {
    expect(
      visibleNavGroups(null).flatMap((g) => g.items).length,
    ).toBe(allNavItems.length - 1); // داشبورد خارج از گروه‌هاست و جدا رندر می‌شود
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
  it("در پایان M7 همه ماژول‌های اصلی و سیستمی آماده‌اند", () => {
    const ready = allNavItems.filter((item) => item.status === "ready");
    expect(ready).toHaveLength(allNavItems.length);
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

describe("منوی گروه‌بندی‌شده (زیرمنوی بازشونده)", () => {
  const groups = visibleNavGroups("admin");

  it("چهار گروه با عناوین پیشنهادی داریم", () => {
    expect(groups.map((g) => g.title)).toEqual([
      "عملیات روزانه",
      "منو و محصولات",
      "مالی و گزارش‌ها",
      "مدیریت سیستم",
    ]);
  });

  it("گروه فعال (صفحه جاری) را پیدا می‌کند و در بقیه موارد null برمی‌گرداند", () => {
    expect(activeGroupTitle("/orders", groups)).toBe("عملیات روزانه");
    expect(activeGroupTitle("/purchases", groups)).toBe("عملیات روزانه");
    expect(activeGroupTitle("/ingredients", groups)).toBe("منو و محصولات");
    expect(activeGroupTitle("/recipes", groups)).toBe("منو و محصولات");
    expect(activeGroupTitle("/finance", groups)).toBe("مالی و گزارش‌ها");
    expect(activeGroupTitle("/break-even", groups)).toBe("مالی و گزارش‌ها");
    // داشبورد آیتم مستقل است و در هیچ گروهی نیست
    expect(activeGroupTitle("/", groups)).toBeNull();
    expect(activeGroupTitle("/health", groups)).toBe("مدیریت سیستم");
    expect(activeGroupTitle("/does-not-exist", groups)).toBeNull();
  });

  it("مسیر زیرمجموعه هم گروه خود را فعال می‌کند", () => {
    expect(activeGroupTitle("/backups/123", groups)).toBe("مدیریت سیستم");
  });

  it("باز/بسته شدن گروه‌ها: پیش‌فرض فقط گروه فعال باز است", () => {
    const open = resolveOpenGroups("/orders", groups, {});
    expect(open["عملیات روزانه"]).toBe(true);
    expect(open["منو و محصولات"]).toBe(false);
    expect(open["مالی و گزارش‌ها"]).toBe(false);
    expect(open["مدیریت سیستم"]).toBe(false);
    // در داشبورد (آیتم مستقل) هیچ گروهی باز نمی‌شود
    const openHome = resolveOpenGroups("/", groups, {});
    expect(Object.values(openHome).every((v) => v === false)).toBe(true);
  });

  it("رأی صریح کاربر بر پیش‌فرض فعال مقدم است (بستن گروه فعال ممکن است)", () => {
    const open = resolveOpenGroups("/orders", groups, { "عملیات روزانه": false, "منو و محصولات": true });
    expect(open["عملیات روزانه"]).toBe(false);
    expect(open["منو و محصولات"]).toBe(true);
    expect(open["مالی و گزارش‌ها"]).toBe(false);
  });

  it("کارمند: گروه عملیات روزانه + سفارش‌های اخیر را می‌بیند", () => {
    const staffGroups = visibleNavGroups("staff");
    expect(staffGroups).toHaveLength(2);
    expect(staffGroups[0].title).toBe("عملیات روزانه");
    expect(staffGroups[0].items.map((i) => i.href)).toEqual(["/orders", "/purchases"]);
    expect(staffGroups[1].title).toBe("مالی و گزارش‌ها");
    expect(staffGroups[1].items.map((i) => i.href)).toEqual(["/recent-orders"]);
  });

  it("داشبورد آیتم مستقل اول منو و خارج از همه گروه‌هاست (بدون زیرمنو)", () => {
    expect(allNavItems[0]).toBe(dashboardNavItem);
    expect(dashboardNavItem.href).toBe("/");
    expect(dashboardNavItem.label).toBe("داشبورد");
    for (const group of navGroups) {
      expect(group.items.some((i) => i.href === "/"), group.title).toBe(false);
    }
    // داشبورد برای کارمند دیده نمی‌شود ولی برای مدیر/حالت بدون پیکربندی قابل دسترس است
    expect(canRoleAccessHref("staff", "/")).toBe(false);
    expect(canRoleAccessHref("admin", "/")).toBe(true);
  });
});
