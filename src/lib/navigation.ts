/**
 * فهرست ماژول‌ها و ناوبری برنامه.
 *
 * این فایل «مبدأ واحد حقیقت» است: منوی دسکتاپ، منوی موبایل، صفحه‌های
 * جای‌نگهدار و نقشه راه پروژه همگی از همین‌جا ساخته می‌شوند.
 * افزودن ماژول جدید = افزودن یک آیتم اینجا + ساخت یک صفحه.
 */

import {
  Activity,
  BarChart3,
  BookOpen,
  Boxes,
  Coffee,
  Database,
  LayoutDashboard,
  Scale,
  Settings,
  ShoppingCart,
  Trash2,
  Truck,
  Users,
  Wallet,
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

export const navGroups: NavGroup[] = [
  {
    title: "عملیات روزانه",
    items: [
      {
        href: "/",
        label: "داشبورد",
        shortLabel: "داشبورد",
        description: "نمای کلی فروش، سود و هشدارهای امروز کافه",
        milestone: "M6",
        status: "ready",
        highlights: [
          "فروش امروز، این هفته و این ماه",
          "سود ناخالص و سود خالص",
          "پرفروش‌ترین و کم‌فروش‌ترین محصولات",
          "توزیع روش‌های پرداخت و ساعت‌های شلوغ",
          "هشدارهای انبار و محصولات کم‌حاشیه",
          "پیشرفت تا نقطه سر به سر",
        ],
        icon: LayoutDashboard,
      },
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
        href: "/inventory",
        label: "انبار",
        shortLabel: "انبار",
        description: "موجودی مواد اولیه، بسته‌بندی فیزیکی و هشدار کمبود",
        milestone: "M3",
        status: "ready",
        highlights: [
          "موجودی کل به واحد پایه (گرم، میلی‌لیتر، عدد)",
          "تعداد بسته/ظرف فیزیکی (مثلاً ۵ بسته قهوه ۱ کیلویی)",
          "تفکیک بسته‌های باز و بسته",
          "چند اندازه بسته‌بندی برای یک ماده",
          "حد هشدار و اعلان کمبود",
          "تاریخچه کامل حرکت‌های موجودی با دلیل",
        ],
        icon: Boxes,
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
          "تبدیل واحد گرم/کیلوگرم، میلی‌لیتر/لیتر و بسته",
          "به‌روزرسانی خودکار موجودی و میانگین موزون بهای مواد",
          "تفکیک «خرید» از «مصرف» و «ضایعات»",
        ],
        icon: Truck,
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
    title: "کالا و منو",
    items: [
      {
        href: "/products",
        label: "محصولات و منو",
        shortLabel: "محصولات",
        description: "مدیریت محصولات، دسته‌بندی، قیمت و حاشیه سود",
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
        label: "دستور پخت و بهای تمام‌شده",
        shortLabel: "دستور پخت",
        description: "ترکیب مواد اولیه، محاسبه بهای تمام‌شده و سود",
        milestone: "M2",
        status: "ready",
        highlights: [
          "مواد اولیه و مقادیر مصرفی هر محصول",
          "بهای تمام‌شده بر اساس قیمت خرید مواد",
          "به‌روزرسانی خودکار هزینه با تغییر قیمت خرید",
          "تاریخچه بهای تمام‌شده",
          "مواد جایگزین و حذفی در دستور پخت",
          "کسر مصرف مواد افزودنی (افزایشی)",
        ],
        icon: BookOpen,
      },
    ],
  },
  {
    title: "مالی و گزارش",
    items: [
      {
        href: "/expenses",
        label: "هزینه‌ها و امور مالی",
        shortLabel: "هزینه‌ها",
        description: "هزینه‌های ثابت و متغیر و محاسبه سود خالص",
        milestone: "M5",
        status: "ready",
        highlights: [
          "هزینه ثابت: اجاره، حقوق، برق، آب، اینترنت، تعمیرات",
          "تفکیک درآمد، تخفیف و فروش خالص",
          "بهای مواد مصرفی و سود ناخالص",
          "هزینه‌های عملیاتی و سود خالص",
          "گزارش سود و زیان روزانه و ماهانه",
        ],
        icon: Wallet,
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
        label: "تحلیل سر به سر",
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
    title: "سیستم",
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

/** همه آیتم‌های ناوبری به ترتیب نمایش. */
export const allNavItems: NavItem[] = navGroups.flatMap((group) => group.items);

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
    throw new Error(`آیتم ناوبری برای مسیر «${href}» در navigation.ts تعریف نشده است.`);
  }
  return item;
}

/** برچسب مرحله برای نمایش، مثلاً «مرحله M4». */
export function milestoneLabel(milestone: MilestoneId): string {
  return `مرحله ${milestone}`;
}

/** تعداد کل ماژول‌های اصلی (۱۳ ماژول طبق سند پروژه). */
export const MODULE_COUNT = moduleNavItems.length;

/**
 * مسیرهایی که نقش «کارمند» (staff) اجازه دسترسی به آن‌ها را دارد.
 * توجه: این فقط لایه رابط کاربری است؛ کنترل واقعی در سرور، Server Actions و
 * سیاست‌های RLS پایگاه داده انجام می‌شود.
 */
export const STAFF_ALLOWED_HREFS = ["/orders", "/purchases"] as const;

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
