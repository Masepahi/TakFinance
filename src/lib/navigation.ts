/**
 * فهرست ماژول‌ها و ناوبری برنامه.
 *
 * این فایل «مبدأ واحد حقیقت» است: منوی دسکتاپ، منوی موبایل، صفحه‌های
 * جای‌نگهدار و نقشه راه پروژه همگی از همین‌جا ساخته می‌شوند.
 * افزودن ماژول جدید = افزودن یک آیتم اینجا + ساخت یک صفحه.
 *
 * گروه‌بندی: چهار گروه با زیرمنوی بازشونده (عملیات روزانه، منو و محصولات،
 * مالی و گزارش‌ها، مدیریت سیستم). صفحه فعال خودکار گروه خود را باز می‌کند.
 */

import {
  Activity,
  BarChart3,
  BookOpen,
  Boxes,
  Clock,
  Coffee,
  Database,
  LayoutDashboard,
  PieChart,
  Scale,
  Settings,
  ShoppingCart,
  Tags,
  Trash2,
  Truck,
  Users,
  Wallet,
  Wheat,
  type LucideIcon,
} from "lucide-react";
import type { Role } from "@/lib/auth/roles";

/** شماره مرحله توسعه (برای نمایش وضعیت روی صفحه‌های جای‌نگهدار). */
export type MilestoneId =
  | "M0"
  | "M1"
  | "M2"
  | "M3"
  | "M4"
  | "M5"
  | "M6"
  | "M7"
  | "M8";

export type ModuleStatus = "ready" | "planned";

export interface NavItem {
  /** مسیر نسبی، بدون پیشوند دامنه */
  href: string;
  /** برچسب کامل برای منوی کناری و کشویی */
  label: string;
  /** برچسب کوتاه برای نوار پایین موبایل */
  shortLabel: string;
  /** توضیح یک‌خطی برای سربرگ صفحه */
  description: string;
  /** مرحله‌ای که این ماژول در آن پیاده‌سازی می‌شود */
  milestone: MilestoneId;
  /** وضعیت پیاده‌سازی */
  status: ModuleStatus;
  /** نقاط کلیدی ماژول (در صفحه جای‌نگهدار نمایش داده می‌شود) */
  highlights: string[];
  icon: LucideIcon;
}

export interface NavGroup {
  title: string;
  items: NavItem[];
}

/**
 * داشبورد: آیتم مستقل منو — بالای گروه‌ها و بدون زیرمنوی بازشونده.
 * (در `allNavItems` اولین آیتم است تا همهٔ مصرف‌کننده‌ها ترتیب درست ببینند.)
 */
export const dashboardNavItem: NavItem = {
  href: "/",
  label: "داشبورد",
  shortLabel: "داشبورد",
  description: "نمای کلی فروش، خرید، سود و کمبودهای انبار کافه",
  milestone: "M6",
  status: "ready",
  highlights: [
    "فروش امروز، این هفته و این ماه",
    "خریدهای امروز (جریان نقدی)",
    "سود ناخالص و سود خالص",
    "کمبودهای انبار و محصولات کم‌حاشیه",
    "پرفروش‌ترین محصولات",
    "پیشرفت تا نقطه سر به سر",
  ],
  icon: LayoutDashboard,
};

export const navGroups: NavGroup[] = [
  {
    title: "عملیات روزانه",
    items: [
      {
        href: "/orders",
        label: "ثبت سفارش",
        shortLabel: "سفارش",
        description: "ثبت سفارش حضوری و بیرون‌بر و دریافت پرداخت",
        milestone: "M4",
        status: "ready",
        highlights: [
          "سفارش حضوری (میز) و بیرون‌بر",
          "چند کالا با تعداد و سفارشی‌سازی",
          "تخفیف، یادداشت و روش‌های پرداخت",
          "پرداخت تقسیمی بین چند روش",
          "کسر خودکار موجودی هنگام ثبت",
          "اسنپ‌شات تاریخی قیمت، بهای تمام‌شده و سود",
          "لغو و ویرایش با مجوز و تاریخچه ممیزی",
        ],
        icon: ShoppingCart,
      },
      {
        href: "/purchases",
        label: "خرید",
        shortLabel: "خرید",
        description: "ثبت سریع خرید مواد اولیه و افزایش موجودی",
        milestone: "M3",
        status: "ready",
        highlights: [
          "انتخاب کلیکی اقلام خرید بر اساس دسته‌بندی",
          "سبد خرید با افزایش/کاهش تعداد و ویرایش قیمت",
          "افزودن قلم جدید در همان لحظه خرید",
          "تبدیل واحد گرم/کیلوگرم، میلی‌لیتر/لیتر و بسته",
          "به‌روزرسانی خودکار موجودی و میانگین موزون بهای مواد",
          "تفکیک «خرید» از «مصرف» و «ضایعات»",
        ],
        icon: Truck,
      },
      {
        href: "/inventory",
        label: "انبار",
        shortLabel: "انبار",
        description: "موجودی مواد اولیه، اصلاح موجودی و تاریخچه حرکت‌ها",
        milestone: "M3",
        status: "ready",
        highlights: [
          "فهرست موجودی با جست‌وجو و فیلتر دسته‌بندی",
          "موجودی به واحد پایه (گرم، میلی‌لیتر، عدد)",
          "ارزش موجودی و هشدار کم‌موجودی/ناموجود",
          "اصلاح موجودی با تاریخ شمسی و پیش‌نمایش مقدار نهایی",
          "تاریخچه کامل حرکت‌های موجودی با دلیل",
          "اقلام نزدیک به انقضا",
        ],
        icon: Boxes,
      },
      {
        href: "/waste",
        label: "ضایعات و اصلاح موجودی",
        shortLabel: "ضایعات",
        description: "ثبت ضایعات، مصرف پرسنل و اختلاف شمارش",
        milestone: "M5",
        status: "ready",
        highlights: [
          "دسته‌ها: اشتباه تهیه، فاسد، منقضی، ریختن، مصرف پرسنل، سایر",
          "کسر خودکار از موجودی با ثبت دلیل",
          "هزینه تخمینی هر ضایعات",
          "گزارش روزانه، هفتگی و ماهانه",
          "پرت درصدی نسبت به کل مصرف",
          "مقایسه مصرف نظری دستور پخت با مصرف واقعی",
        ],
        icon: Trash2,
      },
    ],
  },
  {
    title: "منو و محصولات",
    items: [
      {
        href: "/products",
        label: "محصولات منو",
        shortLabel: "محصولات",
        description: "فقط محصولات قابل سفارش مشتری: قیمت، حاشیه سود و وضعیت",
        milestone: "M2",
        status: "ready",
        highlights: [
          "نام، دسته‌بندی، توضیحات و قیمت فروش",
          "بهای تمام‌شده از دستور پخت",
          "سود ناخالص و درصد حاشیه سود",
          "هشدار محصولات کم‌حاشیه",
          "تاریخچه تغییر قیمت",
          "گروه‌های سفارشی‌سازی و افزودنی‌ها",
        ],
        icon: Coffee,
      },
      {
        href: "/recipes",
        label: "رسپی‌ها",
        shortLabel: "رسپی",
        description: "اتصال محصولات منو به مواد اولیه و محاسبه بهای تمام‌شده",
        milestone: "M2",
        status: "ready",
        highlights: [
          "نمایش فقط محصولات منو (مواد اولیه جداگانه مدیریت می‌شوند)",
          "انتخاب ماده اولیه و مقدار مصرف هرکدام",
          "بهای تمام‌شده بر اساس میانگین قیمت خرید مواد",
          "به‌روزرسانی خودکار هزینه با تغییر قیمت خرید",
          "تاریخچه بهای تمام‌شده",
          "محاسبه مجدد هنگام تغییر رسپی",
        ],
        icon: BookOpen,
      },
      {
        href: "/ingredients",
        label: "مواد اولیه",
        shortLabel: "مواد اولیه",
        description: "مدیریت مستقل مواد اولیه: نام، دسته، واحد، موجودی و حد هشدار",
        milestone: "M3",
        status: "ready",
        highlights: [
          "نام، دسته‌بندی و واحد اندازه‌گیری پایه",
          "موجودی فعلی و میانگین قیمت خرید",
          "حد هشدار موجودی و وضعیت فعال/غیرفعال",
          "جست‌وجو و فیلتر دسته‌بندی",
          "اندازه‌های بسته‌بندی هر ماده",
          "جدا از محصولات فروشی (هرگز در منوی مشتری دیده نمی‌شود)",
        ],
        icon: Wheat,
      },
      {
        href: "/categories",
        label: "دسته‌بندی‌ها",
        shortLabel: "دسته‌ها",
        description: "دسته‌بندی محصولات منو: افزودن، ویرایش و ترتیب نمایش",
        milestone: "M2",
        status: "ready",
        highlights: [
          "افزودن و ویرایش دسته‌بندی محصولات",
          "فعال/غیرفعال‌سازی بدون حذف داده تاریخی",
          "ترتیب نمایش در منو و POS",
          "گروه‌بندی محصولات در گزارش‌ها",
        ],
        icon: Tags,
      },
    ],
  },
  {
    title: "مالی و گزارش‌ها",
    items: [
      {
        href: "/recent-orders",
        label: "سفارش‌های اخیر",
        shortLabel: "اخیر",
        description: "۴۰ سفارش آخر: مشاهده، پرداخت، ویرایش و لغو",
        milestone: "M4",
        status: "ready",
        highlights: [
          "۴۰ سفارش آخر (مدیر: همه کاربران — کارمند: سفارش‌های خودش)",
          "پرداخت سفارش باز و ویرایش تخفیف",
          "ویرایش تاریخ، لغو سفارش و حذف قلم با تأیید",
        ],
        icon: Clock,
      },
      {
        href: "/expenses",
        label: "هزینه‌ها",
        shortLabel: "هزینه‌ها",
        description: "ثبت، ویرایش و حذف هزینه‌های ثابت و متغیر با فیلتر و جست‌وجو",
        milestone: "M5",
        status: "ready",
        highlights: [
          "عنوان، مبلغ، تاریخ شمسی، دسته‌بندی و توضیحات",
          "دسته‌بندی ثابت (اجاره، حقوق) و متغیر",
          "ویرایش و حذف با تأیید و ثبت Audit",
          "جست‌وجو بر اساس تاریخ، دسته و عنوان",
          "جمع کل و جمع هر دسته‌بندی",
          "نمایش خریدهای همان دوره بدون دوباره‌شماری",
        ],
        icon: Wallet,
      },
      {
        href: "/finance",
        label: "درآمد و گزارش مالی",
        shortLabel: "مالی",
        description: "صورت درآمد و هزینه، جریان نقدی خریدها و بدون دوباره‌شماری",
        milestone: "M5",
        status: "ready",
        highlights: [
          "درآمد خالص، بهای مواد، سود ناخالص و خالص",
          "خریدها با جزئیات اقلام و برگشت/مرجوعی",
          "هزینه‌های ثابت و متغیر بر اساس دسته",
          "جریان نقدی دوره (خرید + هزینه) جدا از سود",
          "بدون دوباره‌شماری خرید به عنوان هزینه",
        ],
        icon: PieChart,
      },
      {
        href: "/analytics",
        label: "گزارش‌ها و تحلیل فروش",
        shortLabel: "گزارش",
        description: "نمودارها و گزارش‌های فروش و سودآوری",
        milestone: "M6",
        status: "ready",
        highlights: [
          "روند فروش روزانه، هفتگی و ماهانه",
          "پرفروش‌ترین و کم‌فروش‌ترین محصولات",
          "عملکرد دسته‌بندی‌های منو",
          "توزیع روش‌های پرداخت",
          "فیلتر بر اساس بازه تاریخ، محصول و دسته‌بندی",
        ],
        icon: BarChart3,
      },
      {
        href: "/break-even",
        label: "تحلیل سربه‌سر",
        shortLabel: "سر به سر",
        description: "نقطه سودآوری با روش حاشیه مشارکت",
        milestone: "M6",
        status: "ready",
        highlights: [
          "حاشیه مشارکت با لحاظ آمیخته فروش (نه میانگین ساده)",
          "درآمد نقطه سر به سر",
          "برآورد تعداد سفارش برای سر به سر شدن",
          "فاصله فعلی تا نقطه سر به سر",
          "سود و زیان روزانه و ماهانه",
        ],
        icon: Scale,
      },
    ],
  },
  {
    title: "مدیریت سیستم",
    items: [
      {
        href: "/backups",
        label: "پشتیبان‌گیری و بایگانی",
        shortLabel: "پشتیبان",
        description: "پشتیبان‌گیری دستی، خروجی خوانا و مشاهده بایگانی",
        milestone: "M7",
        status: "ready",
        highlights: [
          "پشتیبان دستی با یک دکمه",
          "خروجی CSV، اکسل‌پسند و JSON ساخت‌یافته",
          "مستند بازیابی کامل (شامل روش Supabase CLI)",
          "تاریخ، حجم، وضعیت و اعتبارسنجی پشتیبان",
          "دانلود، حذف با تأیید و مدیریت فضای ذخیره‌سازی",
          "حالت بایگانی خواندنی برای مشاهده گزارش‌های گذشته",
        ],
        icon: Database,
      },
      {
        href: "/users",
        label: "کاربران و دسترسی‌ها",
        shortLabel: "کاربران",
        description: "مدیریت نقش‌ها و سطوح دسترسی تیم",
        milestone: "M1",
        status: "ready",
        highlights: [
          "دو نقش: مدیر و کارمند",
          "ساخت کاربر و تغییر نقش توسط مدیر",
          "فعال/غیرفعال‌سازی بدون حذف تاریخچه",
          "کنترل دسترسی در سطح پایگاه داده (RLS)",
          "تاریخچه ممیزی اقدامات حساس",
        ],
        icon: Users,
      },
      {
        href: "/settings",
        label: "تنظیمات",
        shortLabel: "تنظیمات",
        description: "پیکربندی کافه، روش‌های پرداخت و واحد‌ها",
        milestone: "M1",
        status: "ready",
        highlights: [
          "اطلاعات پایه کافه",
          "روش‌های پرداخت قابل پیکربندی (نقدی، کارت، سایر)",
          "ارز پیش‌فرض: تومان",
          "تقویم جلالی و منطقه زمانی",
        ],
        icon: Settings,
      },
      {
        href: "/health",
        label: "سلامت سیستم",
        shortLabel: "سلامت",
        description: "بررسی پیکربندی، اتصال و وضعیت اجرای برنامه",
        milestone: "M0",
        status: "ready",
        highlights: [
          "وضعیت پیکربندی متغیرهای محیطی",
          "بررسی اتصال به Supabase",
          "نسخه‌های برنامه و زمان اجرا",
        ],
        icon: Activity,
      },
    ],
  },
];

/** همه آیتم‌های ناوبری به ترتیب نمایش (داشبورد اول). */
export const allNavItems: NavItem[] = [
  dashboardNavItem,
  ...navGroups.flatMap((group) => group.items),
];

/** فقط ماژول‌های اصلی (بدون صفحه‌های سیستمی). */
export const moduleNavItems: NavItem[] = allNavItems.filter(
  (item) => item.href !== "/health",
);

/** آیتم‌های نوار پایین موبایل (چهار مورد پرکاربرد). */
export const primaryMobileNavItems: NavItem[] = ["/", "/orders", "/inventory", "/analytics"].map(
  (href) => {
    const item = allNavItems.find((nav) => nav.href === href);
    if (!item) throw new Error(`آیتم ناوبری برای ${href} یافت نشد`);
    return item;
  },
);

export function findNavItem(href: string): NavItem | undefined {
  return allNavItems.find((item) => item.href === href);
}

/**
 * دریافت قطعی یک آیتم ناوبری.
 * اگر آدرس اشتباه باشد در زمان ساخت صفحه خطا می‌دهد تا اشتباه زود دیده شود.
 */
export function requireNavItem(href: string): NavItem {
  const item = findNavItem(href);
  if (!item) {
    throw new Error(`آیتم ناوبری برای «${href}» در navigation.ts تعریف نشده است.`);
  }
  return item;
}

/** برچسب مرحله برای نمایش، مثلاً «مرحله M4». */
export function milestoneLabel(milestone: MilestoneId): string {
  return `مرحله ${milestone}`;
}

/** تعداد کل ماژول‌های اصلی. */
export const MODULE_COUNT = moduleNavItems.length;

/**
 * مسیرهایی که نقش «کارمند» (staff) اجازه دسترسی به آن‌ها را دارد.
 * توجه: این فقط لایه رابط کاربری است؛ کنترل واقعی در سرور، Server Actions و
 * سیاست‌های RLS پایگاه داده انجام می‌شود.
 */
export const STAFF_ALLOWED_HREFS = ["/orders", "/purchases", "/recent-orders"] as const;

/**
 * نقش بیننده منو:
 *  - Role: کاربر واردشده با همان نقش
 *  - "guest": پیکربندی‌شده اما بدون نشست معتبر (منو خالی)
 *  - null: حالت بدون پیکربندی Supabase (همه موارد برای توسعه/آزمون نمایش داده می‌شود)
 */
export type NavViewer = Role | "guest" | null;

export function canRoleAccessHref(role: Role, href: string): boolean {
  if (role === "admin") return true;
  return (STAFF_ALLOWED_HREFS as readonly string[]).includes(href);
}

/** گروه‌های منو که این بیننده اجازه دیدن‌شان را دارد. */
export function visibleNavGroups(viewer: NavViewer): NavGroup[] {
  if (viewer === null) return navGroups;
  if (viewer === "guest") return [];
  return navGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => canRoleAccessHref(viewer, item.href)),
    }))
    .filter((group) => group.items.length > 0);
}

const STAFF_MOBILE_HREFS = ["/orders", "/purchases"];

/** آیتم‌های نوار پایین موبایل بر اساس نقش بیننده. */
export function primaryMobileNavItemsFor(viewer: NavViewer): NavItem[] {
  if (viewer === null) return primaryMobileNavItems;
  if (viewer === "guest") return [];
  const hrefs =
    viewer === "staff"
      ? STAFF_MOBILE_HREFS
      : primaryMobileNavItems.map((item) => item.href);
  return hrefs.map((href) => requireNavItem(href));
}

// ---------------------------------------------------------------------------
// منوی گروه‌بندی‌شده (زیرمنوی بازشونده)
// ---------------------------------------------------------------------------

/** آیا مسیر جاری با آدرس آیتم منو مطابقت دارد؟ */
export function isActivePath(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** عنوان گروهی که مسیر جاری داخل آن است (برای باز کردن خودکار). */
export function activeGroupTitle(
  pathname: string,
  groups: Array<{ title: string; items: Array<{ href: string }> }>,
): string | null {
  for (const group of groups) {
    if (group.items.some((item) => isActivePath(pathname, item.href))) {
      return group.title;
    }
  }
  return null;
}

/**
 * مجموعه گروه‌های باز در یک لحظه: رأی صریح کاربر (باز/بسته) مقدم است؛
 * اگر کاربر برای گروهی تصمیمی نگرفته باشد، گروهِ صفحه فعال باز است.
 * این تابع خالص است تا رفتار منو بدون رندر قابل آزمون باشد.
 */
export function resolveOpenGroups(
  pathname: string,
  groups: Array<{ title: string; items: Array<{ href: string }> }>,
  userOpen: Record<string, boolean>,
): Record<string, boolean> {
  const active = activeGroupTitle(pathname, groups);
  const result: Record<string, boolean> = {};
  for (const group of groups) {
    result[group.title] = userOpen[group.title] ?? group.title === active;
  }
  return result;
}

/** کلید ذخیره حالت جمع‌شده Sidebar در localStorage */
export const SIDEBAR_COLLAPSED_KEY = "tak.sidebar.collapsed";

/** تغییر حالت جمع‌شده (فقط آیکونها) */
export function nextCollapsed(current: boolean): boolean {
  return !current;
}
