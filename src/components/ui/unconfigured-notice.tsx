import Link from "next/link";
import { ArrowLeft, TriangleAlert } from "lucide-react";
import { Card, CardBody } from "@/components/ui/card";

/**
 * راهنمای نمایش‌داده‌شده وقتی Supabase هنوز در ‎.env.local پیکربندی نشده است.
 * به‌جای خطای مبهم، مسیر دقیق راه‌اندازی را نشان می‌دهد.
 */
export function UnconfiguredNotice({
  title = "پایگاه داده هنوز متصل نشده است",
  description = "برای فعال‌شدن این بخش، باید آدرس و کلیدهای پروژه Supabase را در فایل ‎.env.local ثبت کنید و برنامه را دوباره اجرا کنید.",
}: {
  title?: string;
  description?: string;
}) {
  return (
    <Card className="mx-auto max-w-xl">
      <CardBody className="space-y-3">
        <div className="flex items-start gap-3">
          <span
            aria-hidden
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-warning-soft text-warning"
          >
            <TriangleAlert className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-foreground">{title}</h2>
            <p className="mt-1 text-sm text-muted">{description}</p>
          </div>
        </div>

        <ol className="list-inside list-decimal space-y-1.5 rounded-lg border border-border bg-background px-4 py-3 text-sm text-muted">
          <li>
            فایل{" "}
            <code dir="ltr" className="rounded bg-surface px-1 py-0.5 text-xs">
              .env.local
            </code>{" "}
            را از روی{" "}
            <code dir="ltr" className="rounded bg-surface px-1 py-0.5 text-xs">
              .env.example
            </code>{" "}
            بسازید.
          </li>
          <li>
            مقدار{" "}
            <code dir="ltr" className="rounded bg-surface px-1 py-0.5 text-xs">
              NEXT_PUBLIC_SUPABASE_URL
            </code>{" "}
            و{" "}
            <code dir="ltr" className="rounded bg-surface px-1 py-0.5 text-xs">
              NEXT_PUBLIC_SUPABASE_ANON_KEY
            </code>{" "}
            را از پنل Supabase وارد کنید.
          </li>
          <li>
            برنامه را دوباره اجرا کنید (
            <code dir="ltr" className="rounded bg-surface px-1 py-0.5 text-xs">
              npm run dev
            </code>
            ).
          </li>
        </ol>

        <Link
          href="/health"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
        >
          مشاهده وضعیت در صفحه سلامت سیستم
          <ArrowLeft aria-hidden className="h-3.5 w-3.5" />
        </Link>
      </CardBody>
    </Card>
  );
}
