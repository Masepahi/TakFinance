"use client";

import { useState, useTransition, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "./button";
import { Spinner } from "./spinner";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "./alert-dialog";
import { FormError } from "./form-error";
import { initialActionState, type ActionState } from "@/lib/action-state";

/** اکشن‌های قدیمی (بدون state) — پاسخ با redirect می‌آید. */
type LegacyAction = (formData: FormData) => void | Promise<void>;
/** اکشن‌های جدید (ActionState) — امضای استاندارد همهٔ اکشن‌های فرم. */
type StateAction = (prev: ActionState, formData: FormData) => Promise<ActionState>;

/**
 * دکمهٔ «حذف/انجام با تأیید» روی AlertDialog — جایگزین تأیید مرورگر.
 *
 * - هم اکشن‌های استاندارد `(prev, formData) => ActionState` و هم اکشن‌های
 *   قدیمی `(formData) => void` را می‌پذیرد (قدیمی‌ها با redirect بسته می‌شوند).
 * - خطا داخل دیالوگ با FormError + toast نشان داده می‌شود و دیالوگ باز می‌ماند؛
 *   موفقیت دیالوگ را می‌بندد و toast موفقیت می‌دهد.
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
  successToast = "انجام شد",
}: {
  action: LegacyAction | StateAction;
  confirmMessage: string;
  fields: Record<string, string>;
  children: ReactNode;
  className?: string;
  /** برای سازگاری با فراخوانی‌های قدیمی؛ در صفحات مهاجرت‌شده حذف شود */
  buttonClassName?: string;
  buttonVariant?: "destructive" | "outline" | "ghost" | "default" | "secondary" | "link";
  buttonSize?: "xs" | "sm" | "default" | "lg" | "icon" | "icon-xs" | "icon-sm";
  confirmLabel?: string;
  cancelLabel?: string;
  pendingText?: string;
  successToast?: string;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, startTransition] = useTransition();

  const handleSubmit = () => {
    const formData = new FormData();
    for (const [key, value] of Object.entries(fields)) {
      formData.append(key, value);
    }
    setError(null);
    startTransition(async () => {
      let result: ActionState;
      if (action.length >= 2) {
        result = await (action as StateAction)(initialActionState, formData);
      } else {
        // اکشن‌های قدیمی redirect می‌کنند (پرش از اینجا) یا void برمی‌گردانند
        await (action as LegacyAction)(formData);
        result = { success: successToast };
      }
      if (result.error) {
        setError(result.error);
        toast.error(result.error);
      } else {
        setOpen(false);
        toast.success(result.success ?? successToast);
      }
    });
  };

  return (
    <span className={className}>
      <Button
        type="button"
        variant={buttonVariant}
        size={buttonSize}
        className={buttonClassName}
        onClick={() => setOpen(true)}
      >
        {children}
      </Button>
      <AlertDialog
        open={open}
        onOpenChange={(nextOpen) => {
          // بستن خودکار (Escape/کلیک بیرون) در حین submitting غیرفعال است
          if (nextOpen || !submitting) setOpen(nextOpen);
        }}
      >
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle>تأیید عملیات</AlertDialogTitle>
            <AlertDialogDescription>{confirmMessage}</AlertDialogDescription>
          </AlertDialogHeader>
          <FormError message={error} />
          <AlertDialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={submitting}
              onClick={() => setOpen(false)}
            >
              {cancelLabel}
            </Button>
            <Button
              type="button"
              variant={buttonVariant}
              size="sm"
              disabled={submitting}
              aria-busy={submitting}
              onClick={handleSubmit}
            >
              {submitting ? (
                <>
                  <Spinner className="size-4" aria-hidden />
                  {pendingText}
                </>
              ) : (
                confirmLabel
              )}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </span>
  );
}
