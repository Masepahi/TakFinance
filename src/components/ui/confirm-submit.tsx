"use client";

import { useRef, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { SubmitButton } from "./submit-button";
import { Button } from "./button";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "./alert-dialog";

/**
 * دکمه انصراف داخل دیالوگ — تا پایان اجرای Server Action غیرفعال می‌ماند.
 * (useFormStatus از فرم والدِ داخل درخت React می‌خواند و از Portal عبور می‌کند.)
 */
function CancelButton({
  children,
  onClick,
}: {
  children: ReactNode;
  onClick?: () => void;
}) {
  const { pending } = useFormStatus();

  return (
    <Button type="button" variant="outline" size="sm" disabled={pending} onClick={onClick}>
      {children}
    </Button>
  );
}

/**
 * فرم Server Action با تأیید «AlertDialog» (برای حذف رکوردها) — جایگزین window.confirm.
 * - دکمه فرم، دیالوگ تأیید را باز می‌کند و دکمه تأییدِ داخل دیالوگ، فرم را
 *   واقعاً submit می‌کند؛ بنابراین pending با `useFormStatus` کار می‌کند.
 * - تا پایان اجرای Server Action دیالوگ باز و دکمه‌ها غیرفعال می‌مانند.
 * - فرم‌های حذف همه با redirect(?status=) پاسخ می‌دهند؛ پس ناوبری صفحه
 *   دیالوگ را به‌طور خودکار می‌بندد.
 */
export function ConfirmActionForm({
  action,
  confirmMessage,
  fields,
  children,
  className,
  buttonClassName,
  buttonVariant = "destructive",
  buttonSize = "xs",
  confirmLabel = "تأیید و انجام",
  cancelLabel = "انصراف",
  pendingText = "در حال حذف…",
}: {
  action: (formData: FormData) => void | Promise<void>;
  confirmMessage: string;
  fields: Record<string, string>;
  children: ReactNode;
  className?: string;
  /** برای سازگاری با فراخوانی‌های قدیمی؛ در فاز مهاجرت صفحات حذف می‌شود */
  buttonClassName?: string;
  buttonVariant?: "destructive" | "outline" | "ghost" | "default" | "secondary" | "link";
  buttonSize?: "xs" | "sm" | "default" | "lg" | "icon";
  confirmLabel?: string;
  cancelLabel?: string;
  pendingText?: string;
}) {
  const formRef = useRef<HTMLFormElement | null>(null);
  const [open, setOpen] = useState(false);

  return (
    <AlertDialog
      open={open}
      onOpenChange={(nextOpen) => {
        // بستنِ خودکار (Escape/کلیک بیرون) غیرفعال است؛ بستن فقط با دکمه انصراف
        if (nextOpen) setOpen(true);
      }}
    >
      <form ref={formRef} action={action} className={className}>
        {Object.entries(fields).map(([key, value]) => (
          <input key={key} type="hidden" name={key} value={value} />
        ))}
        <SubmitButton
          type="button"
          variant={buttonVariant}
          size={buttonSize}
          className={buttonClassName}
          onClick={() => setOpen(true)}
        >
          {children}
        </SubmitButton>
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle>تأیید عملیات</AlertDialogTitle>
            <AlertDialogDescription>{confirmMessage}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <CancelButton onClick={() => setOpen(false)}>{cancelLabel}</CancelButton>
            {/* محتوای دیالوگ با Portal خارج از <form> رندر می‌شود؛ پس submit واقعی
                با requestSubmit انجام می‌شود و useFormStatus همچنان pending را می‌خواند */}
            <SubmitButton
              type="button"
              variant={buttonVariant}
              size="sm"
              pendingText={pendingText}
              onClick={() => formRef.current?.requestSubmit()}
            >
              {confirmLabel}
            </SubmitButton>
          </AlertDialogFooter>
        </AlertDialogContent>
      </form>
    </AlertDialog>
  );
}
