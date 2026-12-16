import { CalendarDays } from "lucide-react";
import { Suspense } from "react";
import { io } from "next/cache";
import { formatJalali } from "@/lib/date/jalali";

/**
 * نمایش تاریخ امروز به وقت تهران.
 *
 * نکته Cache Components (Next.js 16):
 * خواندن `new Date()` هنگام ساخت صفحه (prerender) با خطای «unstable value»
 * متوقف می‌شود. راه‌حل رسمی Next.js 16: فراخوانی `await io()` از `next/cache`
 * پیش از خواندن مقدار، داخل یک مرز `<Suspense>`. بخش بعد از io فقط در زمان
 * درخواست اجرا می‌شود و پوسته استاتیک صفحه فوری نمایش داده می‌شود.
 *
 * این کامپوننت سمت سرور است و منطقه زمانی تهران را روی سرور اعمال می‌کند تا
 * بین سرور و مرورگر (با هر منطقه زمانی) اختلاف hydration ایجاد نشود.
 */
export function TodayBadge({ className = "" }: { className?: string }) {
  return (
    <Suspense
      fallback={
        <span className={`inline-flex items-center gap-1.5 text-xs text-muted ${className}`}>
          <CalendarDays aria-hidden className="h-3.5 w-3.5" />
          <span>…</span>
        </span>
      }
    >
      <TodayBadgeLive className={className} />
    </Suspense>
  );
}

async function TodayBadgeLive({ className }: { className: string }) {
  await io();
  const now = new Date();

  return (
    <span
      className={`inline-flex items-center gap-1.5 text-xs text-muted ${className}`}
      title="تاریخ امروز به وقت تهران"
    >
      <CalendarDays aria-hidden className="h-3.5 w-3.5 shrink-0" />
      <span>{formatJalali(now, { style: "long", weekday: true })}</span>
    </span>
  );
}
