"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Menu, X } from "lucide-react";
import {
  dashboardNavItem,
  primaryMobileNavItemsFor,
  resolveOpenGroups,
  visibleNavGroups,
  type NavItem,
  type NavViewer,
} from "@/lib/navigation";
import { BrandMark } from "./brand";
import { NavGroupSections, isActivePath } from "./sidebar";

/**
 * ناوبری موبایل: نوار پایین برای چهار مقصد پرکاربرد + دکمه «بیشتر»
 * که یک کشوی کامل با همه ماژول‌ها باز می‌کند.
 *
 * چرا نوار پایین؟ ثبت سفارش و انبار پرتکرارترین کارهای صندوق‌دار و گارسون‌اند
 * و باید در یک ضربه در دسترس باشند.
 *
 * `footer` از layout می‌آید (جعبه کاربر و خروج از حساب) و پایین کشو نمایش داده می‌شود.
 */
export function MobileNav({
  footer,
  role,
}: {
  footer?: ReactNode;
  role: NavViewer;
}) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const groups = visibleNavGroups(role);
  const primaryItems = primaryMobileNavItemsFor(role);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
  const resolvedOpen = resolveOpenGroups(pathname, groups, openGroups);

  // بستن کشو با کلید Escape
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open]);

  // جلوگیری از اسکرول صفحه پشت کشو
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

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

      {open ? (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="منوی برنامه">
          <button
            type="button"
            aria-label="بستن منو"
            onClick={() => setOpen(false)}
            className="absolute inset-0 bg-neutral-900/40"
          />
          <div className="absolute inset-y-0 start-0 flex w-72 max-w-[85%] flex-col border-e border-border bg-surface shadow-xl">
            <div className="flex h-14 shrink-0 items-center justify-between border-b border-border px-4">
              <BrandMark />
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="بستن منو"
                className="rounded-lg p-1.5 text-muted hover:bg-neutral-100 hover:text-foreground"
              >
                <X aria-hidden className="h-5 w-5" />
              </button>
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

            {footer ? (
              <div className="shrink-0 border-t border-border px-4 py-3">{footer}</div>
            ) : null}
          </div>
        </div>
      ) : null}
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
