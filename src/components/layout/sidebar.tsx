"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  useEffect,
  useSyncExternalStore,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { ChevronsLeft, ChevronsRight, Coffee } from "lucide-react";
import {
  Sidebar as SidebarPrimitive,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarProvider,
  SidebarRail,
} from "@/components/ui/sidebar";
import {
  SIDEBAR_COLLAPSED_KEY,
  dashboardNavItem,
  nextCollapsed,
  resolveOpenGroups,
  visibleNavGroups,
  type NavGroup,
  type NavItem,
  type NavViewer,
} from "@/lib/navigation";
import { BrandMark } from "./brand";

export { isActivePath } from "@/lib/navigation";

// ---------------------------------------------------------------------------
// فروشگاه کوچک حالت جمع‌شده Sidebar (بدون کتابخانه اضافه)
// از useSyncExternalStore استفاده می‌شود تا رندر سرور (باز) و کلاینت بدون
// ناهماهنگی هیدریشن همگام شوند و خواندن از localStorage در رندر اولیه امن باشد.
// ---------------------------------------------------------------------------
const readCollapsed = (): boolean => {
  try {
    return typeof window !== "undefined" && window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "1";
  } catch {
    return false;
  }
};
const listeners = new Set<() => void>();
function subscribeSidebarCollapsed(callback: () => void): () => void {
  listeners.add(callback);
  return () => {
    listeners.delete(callback);
  };
}
function setSidebarCollapsed(next: boolean): void {
  try {
    window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, next ? "1" : "0");
  } catch {
    /* حالت خصوصی مرورگر — بدون ذخیره */
  }
  listeners.forEach((listener) => listener());
}

/**
 * فهرست گروه‌های منو با زیرمنوی بازشونده — مشترک بین Sidebar دسکتاپ و
 * کشوی موبایل. گروه فعال (صفحه جاری) خودکار باز می‌شود و کلیک روی
 * عنوان گروه، آن را باز/بسته می‌کند (انیمیشن کوتاه grid-rows).
 */
export function NavGroupSections({
  groups,
  pathname,
  open,
  onToggle,
  compact = false,
}: {
  groups: NavGroup[];
  pathname: string;
  open: Record<string, boolean>;
  onToggle: (title: string) => void;
  /** حالت فقط-آیکون (Sidebar جمع‌شده) */
  compact?: boolean;
}) {
  return (
    <div className={compact ? "space-y-1" : "space-y-5"}>
      {groups.map((group) => {
        const isOpen = open[group.title] ?? false;
        return (
          <div key={group.title}>
            <button
              type="button"
              onClick={() => onToggle(group.title)}
              aria-expanded={isOpen}
              aria-controls={`nav-group-${group.title}`}
              title={compact ? group.title : undefined}
              className={`flex w-full items-center justify-between gap-1 rounded-lg text-start transition-colors ${
                compact
                  ? "justify-center px-2 py-2 text-muted hover:bg-neutral-100 hover:text-foreground"
                  : "px-3 py-1.5 text-xs font-semibold text-muted hover:text-foreground"
              }`}
            >
              {compact ? null : <span className="truncate">{group.title}</span>}
              {compact ? (
                <span aria-hidden className="h-px w-5 bg-border" />
              ) : (
                <svg
                  aria-hidden
                  viewBox="0 0 12 12"
                  className={`h-3 w-3 shrink-0 transition-transform duration-200 ${isOpen ? "rotate-90" : ""}`}
                >
                  <path d="M8 2 L4 6 L8 10" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              )}
            </button>
            <div
              id={`nav-group-${group.title}`}
              className={`grid transition-[grid-template-rows] duration-200 ease-out ${isOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}
            >
              <ul className="min-h-0 overflow-hidden space-y-0.5">
                {group.items.map((item) => (
                  <SidebarLink key={item.href} item={item} pathname={pathname} compact={compact} />
                ))}
              </ul>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function SidebarLink({ item, pathname, compact }: { item: NavItem; pathname: string; compact: boolean }) {
  const Icon = item.icon;
  const active =
    item.href === "/"
      ? pathname === "/"
      : pathname === item.href || pathname.startsWith(`${item.href}/`);

  return (
    <li>
      <Link
        href={item.href}
        aria-current={active ? "page" : undefined}
        title={compact ? item.label : undefined}
        className={`flex items-center gap-2.5 rounded-lg text-sm transition-colors ${
          compact ? "justify-center px-2 py-2" : "px-3 py-2"
        } ${
          active
            ? "bg-primary-soft font-semibold text-primary"
            : "text-muted hover:bg-neutral-100 hover:text-foreground"
        }`}
      >
        <Icon aria-hidden className="h-4 w-4 shrink-0" />
        {compact ? null : <span className="truncate">{item.label}</span>}
      </Link>
    </li>
  );
}

/** عرض منو در حالت باز و جمع‌شده — هماهنگ با متغیرهای SidebarProvider */
const SIDEBAR_W = "16rem";
const SIDEBAR_W_ICON = "4.5rem";

/**
 * منوی کناری دسکتاپ (از `lg` به بالا) روی پرایمیتیوهای shadcn Sidebar.
 *
 * امکانات: گروه‌های بازشونده، بازشدن خودکار گروه صفحه فعال، حالت جمع‌شده
 * (فقط آیکونها) که در localStorage ذخیره می‌شود و عرض Sidebar را از طریق
 * متغیر CSS `--sidebar-w` به چیدمان صفحه اعلام می‌کند.
 *
 * جهت: `side="right"` (سمت شروع در RTL) — کلاس‌های border با نسخه منطقی
 * (`border-e`) هم‌راستا با طراحی قبلی بازنویسی شده‌اند.
 *
 * `footer` و `section` کامپوننت‌های سمت سرور هستند که از layout داده می‌شوند؛
 * کامپوننت‌های کلاینت نمی‌توانند مستقیماً کامپوننت سمت سرور وارد کنند.
 * `section` (مثل «سفارش‌های اخیر») زیر منو نمایش داده می‌شود و در حالت
 * جمع‌شده منو پنهان است — همان‌طور که فوتر پنهان می‌شود.
 */
export function Sidebar({
  footer,
  section,
  role,
}: {
  footer?: ReactNode;
  section?: ReactNode;
  role: NavViewer;
}) {
  const pathname = usePathname();
  const groups = visibleNavGroups(role);
  const collapsed = useSyncExternalStore(
    subscribeSidebarCollapsed,
    readCollapsed,
    () => false,
  );
  const [userOpen, setUserOpen] = useState<Record<string, boolean>>({});
  const [prevPathname, setPrevPathname] = useState(pathname);

  // اعلام عرض منو به چیدمان صفحه از طریق متغیر CSS
  useEffect(() => {
    document.documentElement.style.setProperty("--sidebar-w", collapsed ? SIDEBAR_W_ICON : SIDEBAR_W);
  }, [collapsed]);

  // باز شدن خودکار گروهِ صفحه هنگام جابه‌جایی بین صفحه‌ها
  if (prevPathname !== pathname) {
    setPrevPathname(pathname);
    const activeTitle = groups.find((g) =>
      g.items.some((i) =>
        i.href === "/" ? pathname === "/" : pathname === i.href || pathname.startsWith(`${i.href}/`),
      ),
    )?.title;
    if (activeTitle && userOpen[activeTitle] !== true) {
      setUserOpen((current) => ({ ...current, [activeTitle]: true }));
    }
  }

  const open = resolveOpenGroups(pathname, groups, userOpen);
  const toggle = (title: string) =>
    setUserOpen((current) => ({ ...current, [title]: !(current[title] ?? false) }));

  return (
    /* در زیر `lg` پوسته موبایل (هدر + نوار پایین) نمایش داده می‌شود؛ منوی دسکتاپ مخفی است */
    <div className="hidden lg:block">
      <SidebarProvider
        open={!collapsed}
        onOpenChange={(value) => setSidebarCollapsed(!value)}
        className="min-h-0"
        style={{ "--sidebar-width": SIDEBAR_W, "--sidebar-width-icon": SIDEBAR_W_ICON } as CSSProperties}
      >
        <SidebarPrimitive
          side="right"
          collapsible="icon"
          /* border-s پیش‌فرض در RTL به لبهٔ صفحه می‌رود؛ border منطقیِ رو به محتوا */
          className="border-e data-[side=right]:border-s-0"
        >
          <SidebarHeader className="flex h-16 shrink-0 flex-row items-center justify-between gap-2 border-b border-border px-3">
            {collapsed ? (
              <span
                aria-hidden
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-fg"
              >
                <Coffee className="h-4 w-4" />
              </span>
            ) : (
              <BrandMark />
            )}
            <button
              type="button"
              onClick={() => setSidebarCollapsed(nextCollapsed(collapsed))}
              aria-label={collapsed ? "باز کردن منو" : "جمع کردن منو"}
              title={collapsed ? "باز کردن منو" : "جمع کردن منو"}
              className="rounded-lg p-1.5 text-muted transition-colors hover:bg-neutral-100 hover:text-foreground"
            >
              {collapsed ? <ChevronsRight aria-hidden className="h-4 w-4" /> : <ChevronsLeft aria-hidden className="h-4 w-4" />}
            </button>
          </SidebarHeader>

          <SidebarContent className="px-3 py-4">
            {/* بدون flex-1 تا بخش «سفارش‌های اخیر» درست زیر منو بنشیند و فضای خالی پایین بماند */}
            <nav aria-label="منوی اصلی" className="flex flex-col">
              {/* داشبورد: آیتم مستقل اول منو — بدون گروه و بدون زیرمنو */}
              {role !== "staff" && role !== "guest" ? (
                <ul className="mb-4 border-b border-border pb-4">
                  <SidebarLink item={dashboardNavItem} pathname={pathname} compact={collapsed} />
                </ul>
              ) : null}
              <NavGroupSections
                groups={groups}
                pathname={pathname}
                open={open}
                onToggle={toggle}
                compact={collapsed}
              />
            </nav>
            {section && !collapsed ? (
              <div className="mt-4 border-t border-border pt-3">{section}</div>
            ) : null}
          </SidebarContent>

          {collapsed ? null : (
            <SidebarFooter className="shrink-0 border-t border-border px-4 py-3">{footer}</SidebarFooter>
          )}

          <SidebarRail
            aria-label={collapsed ? "باز کردن منو" : "جمع کردن منو"}
            title={collapsed ? "باز کردن منو" : "جمع کردن منو"}
          />
        </SidebarPrimitive>
      </SidebarProvider>
    </div>
  );
}
