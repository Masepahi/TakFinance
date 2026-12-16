/** وضعیت هر مرحله در نقشه راه پروژه. */
export type RoadmapStatus = "done" | "next" | "planned";

export interface RoadmapMilestone {
  id: string;
  title: string;
  status: RoadmapStatus;
  summary: string;
}

/**
 * نقشه راه پروژه — همان ترتیبی که در سند PROJECT_PLAN.md آمده است.
 * وضعیت‌ها با پیشرفت واقعی توسعه به‌روزرسانی می‌شوند.
 */
export const roadmap: RoadmapMilestone[] = [
  {
    id: "M0",
    title: "پایه پروژه",
    status: "done",
    summary: "Next.js، چیدمان راست‌چین فارسی، پوسته برنامه، اتصال Supabase و مستندات",
  },
  {
    id: "M1",
    title: "پایگاه داده و ورود کاربران",
    status: "done",
    summary: "اسکیمای کامل با RLS، ورود با Supabase، نقش‌ها، مدیریت کاربران و تنظیمات",
  },
  {
    id: "M2",
    title: "محصولات، مواد اولیه و دستور پخت",
    status: "next",
    summary: "مدیریت منو، بهای تمام‌شده خودکار و سیستم افزودنی‌ها",
  },
  {
    id: "M3",
    title: "انبار و خرید",
    status: "planned",
    summary: "موجودی، بسته‌بندی فیزیکی، ثبت خرید و تاریخچه حرکت کالا",
  },
  {
    id: "M4",
    title: "ثبت سفارش و پرداخت",
    status: "planned",
    summary: "سفارش با اسنپ‌شات تاریخی، کسر خودکار موجودی و پرداخت چندگانه",
  },
  {
    id: "M5",
    title: "ضایعات و هزینه‌ها",
    status: "planned",
    summary: "ثبت ضایعات، هزینه‌های عملیاتی و گزارش سود و زیان",
  },
  {
    id: "M6",
    title: "داشبورد و تحلیل",
    status: "planned",
    summary: "نمودارهای فروش، گزارش سود و تحلیل نقطه سر به سر",
  },
  {
    id: "M7",
    title: "پشتیبان‌گیری و بایگانی",
    status: "planned",
    summary: "پشتیبان قابل بازیابی، خروجی‌های خوانا و مشاهده داده‌های گذشته",
  },
  {
    id: "M8",
    title: "اعتبارسنجی نهایی و استقرار",
    status: "planned",
    summary: "آزمون‌های یکپارچه، بررسی دسترسی‌ها و آماده‌سازی انتشار",
  },
];

export const STATUS_LABELS: Record<RoadmapStatus, string> = {
  done: "انجام شده",
  next: "مرحله بعدی",
  planned: "در نوبت",
};
