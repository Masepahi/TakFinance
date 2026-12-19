"use client";

import { useRef, type ReactNode } from "react";

/**
 * فرم Server Action با دکمه «تأیید نهایی» (برای حذف رکوردها).
 * از `window.confirm` مرورگر استفاده می‌کند و سپس فرم را با requestSubmit
 * می‌فرستد — بدون کتابخانه اضافه و بدون تأخیر در رندر سرور.
 */
export function ConfirmActionForm({
  action,
  confirmMessage,
  fields,
  children,
  className,
  buttonClassName = "rounded-md border border-danger/40 bg-surface px-2.5 py-1.5 text-[11px] font-medium text-danger hover:bg-danger-soft",
}: {
  action: (formData: FormData) => void | Promise<void>;
  confirmMessage: string;
  fields: Record<string, string>;
  children: ReactNode;
  className?: string;
  buttonClassName?: string;
}) {
  const formRef = useRef<HTMLFormElement | null>(null);

  return (
    <form ref={formRef} action={action} className={className}>
      {Object.entries(fields).map(([key, value]) => (
        <input key={key} type="hidden" name={key} value={value} />
      ))}
      <button
        type="button"
        className={buttonClassName}
        onClick={() => {
          if (window.confirm(confirmMessage)) {
            formRef.current?.requestSubmit();
          }
        }}
      >
        {children}
      </button>
    </form>
  );
}
