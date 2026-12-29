"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Menu, X } from "lucide-react";
import {
  dashboardNavItem,
  primaryMobileNavItemsFor,
  resolveOpenGroups,
  visibleNavGroups,
  type NavItem,
  type NavViewer,
} from "@/lib/navigation";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet";
import { BrandMark } from "./brand";
import { NavGroupSections, isActivePath } from "./sidebar";

/**
 * ناوبری موبایل: نوار پایین برای چهار مقصد پرکاربرد + دکمه «بیشتر»
 * که یک کشوی کامل با همه ماژول‌ها (پرایمیتیو Sheet با side="start" یعنی
 * راست در RTL) باز می‌کند.
 *
 * چرا نوار پایین؟ ثبت سفارش و انبار پرتکرارترین کارهای صندوق‌دار و گارسون‌اند
 * و باید در یک ضربه در دسترس باشند.
 *
 * بستن با Escape، قفل اسکرول و کلیک روی پس‌زمینه توسط Radix Dialog مدیریت
 * می‌شود؛ بستن خودکار هنگام جابه‌جایی بین صفحه‌ها در همین کامپوننت است.
 *
 * `footer` از layout می‌آید (جعبه کاربر و خروج از حساب) و پایین کشو نمایش داده می‌شود؛
 * `section` (مثل «سفارش‌های اخیر») بالای فوتر و با اسکرول خودش نمایش داده می‌شود.
 */
export function MobileNav({
  footer,
  section,
  role,
}: {
  footer?: ReactNode;
  section?: ReactNode;
  role: NavViewer;
}) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const groups = visibleNavGroups(role);
  const primaryItems = primaryMobileNavItemsFor(role);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
  const resolvedOpen = resolveOpenGroups(pathname, groups, openGroups);

  // بستن خودکار کشو هنگام جابه‌جایی بین صفحه‌ها.
  // الگوی پیشنهادی ری‌اکت: تنظیم state هنگام رندر (نه داخل effect) تا رندر زنجیره‌ای ایجاد نشود.
  const [previousPathname, setPreviousPathname] = useState(pathname);
  if (previousPathname !== pathname) {
    setPreviousPathname(pathname);
    if (open) setOpen(false);
  }

  return (
    <>
      <nav
        aria-label="ناوبری سریع"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface lg:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <ul
          className="grid"
          style={{
            gridTemplateColumns: `repeat(${primaryItems.length + 1}, minmax(0, 1fr))`,
          }}
        >
          {primaryItems.map((item) => (
            <BottomNavItem key={item.href} item={item} pathname={pathname} />
          ))}
          <li>
            <button
              type="button"
              onClick={() => setOpen(true)}
              aria-expanded={open}
              className="flex w-full flex-col items-center justify-center gap-0.5 px-1 py-2 text-[11px] text-muted hover:text-foreground"
            >
              <Menu aria-hidden className="h-5 w-5" />
              <span>بیشتر</span>
            </button>
          </li>
        </ul>
      </nav>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          /* در RTL سمتی که کشو از آن باز می‌شود = راست */
          side="right"
          showCloseButton={false}
          className="w-72 max-w-[85%] gap-0 border-e bg-surface text-foreground shadow-xl data-[side=right]:w-72 data-[side=right]:border-s-0 lg:hidden"
        >
          <SheetTitle className="sr-only">منوی برنامه</SheetTitle>
          <SheetDescription className="sr-only">
            دسترسی به همه ماژول‌های کافه
          </SheetDescription>
          <div className="flex h-14 shrink-0 items-center justify-between border-b border-border px-4">
            <BrandMark />
            <SheetClose
              aria-label="بستن منو"
              className="rounded-lg p-1.5 text-muted transition-colors hover:bg-neutral-100 hover:text-foreground"
            >
              <X aria-hidden className="h-5 w-5" />
            </SheetClose>
          </div>

          <nav aria-label="همه ماژول‌ها" className="flex-1 overflow-y-auto px-3 py-4">
            {role !== "staff" && role !== "guest" ? (
              <ul className="mb-4 border-b border-border pb-4">
                <li>
                  <Link
                    href="/"
                    aria-current={pathname === "/" ? "page" : undefined}
                    className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm ${
                      pathname === "/"
                        ? "bg-primary-soft font-semibold text-primary"
                        : "text-muted hover:bg-neutral-100 hover:text-foreground"
                    }`}
                  >
                    <dashboardNavItem.icon aria-hidden className="h-4 w-4 shrink-0" />
                    <span className="truncate">{dashboardNavItem.label}</span>
                  </Link>
                </li>
              </ul>
            ) : null}
            <NavGroupSections
              groups={groups}
              pathname={pathname}
              open={resolvedOpen}
              onToggle={(title) =>
                setOpenGroups((current) => ({ ...current, [title]: !(current[title] ?? false) }))
              }
            />
          </nav>

          {section ? (
            /* سقف ارتفاع + اسکرول مستقل تا منو و فوتر کشو همیشه در دسترس بمانند */
            <div className="max-h-[40vh] shrink-0 overflow-y-auto border-t border-border px-3 py-3">{section}</div>
          ) : null}

          {footer ? (
            <div className="shrink-0 border-t border-border px-4 py-3">{footer}</div>
          ) : null}
        </SheetContent>
      </Sheet>
    </>
  );
}

function BottomNavItem({ item, pathname }: { item: NavItem; pathname: string }) {
  const Icon = item.icon;
  const active = isActivePath(pathname, item.href);

  return (
    <li>
      <Link
        href={item.href}
        aria-current={active ? "page" : undefined}
        className={`flex w-full flex-col items-center justify-center gap-0.5 px-1 py-2 text-[11px] ${
          active ? "font-semibold text-primary" : "text-muted"
        }`}
      >
        <Icon aria-hidden className="h-5 w-5" />
        <span className="truncate">{item.shortLabel}</span>
      </Link>
    </li>
  );
}
