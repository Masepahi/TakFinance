"use client";

import { useFormStatus } from "react-dom";
import type { ComponentProps, ReactNode } from "react";
import { Button } from "./button";
import { Spinner } from "./spinner";

type ButtonVariant = ComponentProps<typeof Button>["variant"];
type ButtonSize = ComponentProps<typeof Button>["size"];

/**
 * دکمهٔ ارسال فرم با وضعیت Loading یکپارچه — روی Button استاندارد shadcn.
 *
 * - pending واقعی را از `useFormStatus` (فرم والد) می‌خواند؛ یعنی فقط وقتی
 *   Server Action واقعاً در حال اجراست Loading نشان داده می‌شود.
 * - تا پایان عملیات غیرفعال است تا کلیک دوباره و ارسال تکراری نداشته باشیم
 *   (محافظت واقعی ثبت تکراری همچنان در سمت سرور/idempotency است).
 * - ظاهر فقط از variant/size کنترل می‌شود؛ از پاس دادن استایل دستی
 *   `bg-primary …` به className پرهیز کنید تا تغییر آینده در یک نقطه اعمال شود.
 */
export function SubmitButton({
  children,
  pendingText = "در حال پردازش…",
  className,
  disabled = false,
  type = "submit",
  onClick,
  title,
  variant = "default",
  size = "default",
}: {
  children: ReactNode;
  pendingText?: string;
  className?: string;
  disabled?: boolean;
  type?: "submit" | "button";
  onClick?: () => void;
  title?: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
}) {
  const { pending } = useFormStatus();

  return (
    <Button
      type={type}
      onClick={onClick}
      title={title}
      disabled={disabled || pending}
      aria-busy={pending}
      variant={variant}
      size={size}
      className={className}
    >
      {pending ? (
        <>
          <Spinner className="size-4" aria-hidden />
          {pendingText}
        </>
      ) : (
        children
      )}
    </Button>
  );
}
