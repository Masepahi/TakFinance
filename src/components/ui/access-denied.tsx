import Link from "next/link";
import { ArrowLeft, ShieldAlert } from "lucide-react";
import { Card, CardBody } from "@/components/ui/card";

/**
 * پیام «دسترسی محدود» برای کاربر واردشده‌ای که نقش لازم برای صفحه را ندارد.
 * کنترل واقعی در سرور و RLS انجام شده؛ این فقط رابط کاربری است.
 */
export function AccessDenied({
  title = "دسترسی محدود",
  description = "نقش کاربری شما اجازه مشاهده این بخش را ندارد. اگر فکر می‌کنید اشتباه است، با مدیر سیستم تماس بگیرید.",
}: {
  title?: string;
  description?: string;
}) {
  return (
    <Card className="mx-auto max-w-lg">
      <CardBody className="flex flex-col items-center gap-3 py-8 text-center">
        <span
          aria-hidden
          className="flex h-12 w-12 items-center justify-center rounded-2xl bg-danger-soft text-danger"
        >
          <ShieldAlert className="h-6 w-6" />
        </span>
        <h2 className="text-base font-bold text-foreground">{title}</h2>
        <p className="text-sm text-muted">{description}</p>
        <Link
          href="/"
          className="mt-1 inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-fg hover:bg-primary-hover"
        >
          بازگشت به داشبورد
          <ArrowLeft aria-hidden className="h-3.5 w-3.5" />
        </Link>
      </CardBody>
    </Card>
  );
}
