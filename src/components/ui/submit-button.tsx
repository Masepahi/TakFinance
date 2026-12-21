"use client";

import { useFormStatus } from "react-dom";
import { Loader2 } from "lucide-react";
import type { ReactNode } from "react";

/**
 * دکمهٔ ارسال فرم با وضعیت Loading یکپارچه.
 *
 * - pending واقعی را از `useFormStatus` (فرم والد) می‌خواند؛ یعنی فقط وقتی
 *   Server Action واقعاً در حال اجراست Loading نشان داده می‌شود.
 * - تا پایان عملیات غیرفعال است تا کلیک دوباره و ارسال تکراری نداشته باشیم
 *   (محافظت واقعی ثبت تکراری همچنان در سمت سرور/idempotency است).
 * - متن و آیکون در حالت عادی و Loading یکسان مرکزچین می‌مانند و تغییر با
 *   `transition-all` نرم است تا پرش ناگهانی اندازه ایجاد نشود.
 */
export function SubmitButton({
  children,
  pendingText = "در حال پردازش…",
  className = "",
  disabled = false,
  type = "submit",
  onClick,
  title,
}: {
  children: ReactNode;
  pendingText?: string;
  className?: string;
  disabled?: boolean;
  type?: "submit" | "button";
  onClick?: () => void;
  title?: string;
}) {
  const { pending } = useFormStatus();

  return (
    <button
      type={type}
      onClick={onClick}
      title={title}
      disabled={disabled || pending}
      aria-busy={pending}
      className={`inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-all duration-150 ${
        pending ? "cursor-wait opacity-60" : ""
      } ${className}`}
    >
      {pending ? (
        <>
          <Loader2 aria-hidden className="h-4 w-4 shrink-0 animate-spin" />
          {pendingText}
        </>
      ) : (
        children
      )}
    </button>
  );
}
