import { CalendarDays } from "lucide-react";
import { Suspense } from "react";
import { connection } from "next/server";
import { formatJalali } from "@/lib/date/jalali";

/**
 * نمایش تاریخ امروز به وقت تهران.
 *
 * نکته Cache Components (Next.js 16):
 * خواندن `new Date()` هنگام ساخت صفحه (prerender) خطا می‌دهد. برای همین
 * با `connection()` مشخص می‌کنیم این بخش «در زمان درخواست» اجرا شود و آن را
 * داخل `<Suspense>` می‌گذاریم تا پوسته استاتیک صفحه معطل نماند.
 *
 * این یک کامپوننت سمت سرور است و باید از یک کامپوننت سمت سرور رندر شود
 * (یا به‌عنوان prop به کامپوننت کلاینت داده شود).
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
  await connection();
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
