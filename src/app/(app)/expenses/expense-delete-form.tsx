"use client";

import { useActionState, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form-error";
import { SubmitButton } from "@/components/ui/submit-button";
import { initialActionState } from "@/lib/action-state";
import { useActionToast } from "@/lib/client/action-toast";
import { deleteExpenseAction } from "./actions";

/** دکمه انصراف داخل دیالوگ — تا پایان اجرای Server Action غیرفعال می‌ماند. */
function CancelButton({ onClick }: { onClick: () => void }) {
  const { pending } = useFormStatus();
  return (
    <Button type="button" variant="outline" size="sm" disabled={pending} onClick={onClick}>
      انصراف
    </Button>
  );
}

/**
 * حذف هزینه با تأیید (AlertDialog) — همان UX حذف با تأیید، برای اکشن‌های
 * `(prev, formData) => Promise<ActionState>`:
 * - خطا با FormError داخل دیالوگ و toast گزارش می‌شود.
 * - موفقیت با toast اطلاع می‌دهد و دیالوگ با اتمام اکشن بسته می‌شود
 *   (بدون وابستگی به ناوبری redirect).
 * ConfirmActionForm مشترک فعلاً امضای اکشن جدید را نمی‌پذیرد (type prop
 * `(formData) => void`)؛ تا گسترش آن در لایه مشترک، این معادل محلی به‌کار می‌رود.
 */
export function ExpenseDeleteForm({ id, title }: { id: string; title: string | null }) {
  const [state, formAction] = useActionState(deleteExpenseAction, initialActionState);
  useActionToast(state);
  const [open, setOpen] = useState(false);
  const formRef = useRef<HTMLFormElement | null>(null);

  // بستن دیالوگ پس از حذف موفق نیازی به effect ندارد: ردیف حذف‌شده با
  // revalidate از جدول خارج می‌شود و این کامپوننت (به‌هم دیالوگ) unmount می‌شود.
  // در خطا دیالوگ باز می‌ماند و FormError داخل آن نمایش داده می‌شود.

  return (
    <AlertDialog
      open={open}
      onOpenChange={(nextOpen) => {
        // بستنِ خودکار (Escape/کلیک بیرون) غیرفعال است؛ بستن فقط با دکمه انصراف
        // یا با unmount خودکار پس از حذف موفق (خروج ردیف از جدول) انجام می‌شود.
        if (nextOpen) setOpen(true);
      }}
    >
      <form ref={formRef} action={formAction} className="inline">
        <input type="hidden" name="id" value={id} />
        <SubmitButton
          type="button"
          variant="destructive"
          size="xs"
          onClick={() => setOpen(true)}
        >
          حذف
        </SubmitButton>
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle>تأیید عملیات</AlertDialogTitle>
            <AlertDialogDescription>
              هزینه «{title ?? "بدون عنوان"}» حذف شود؟ این عملیات با تأیید نهایی انجام می‌شود و در Audit Log ثبت می‌ماند.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <FormError message={state.error} />
          <AlertDialogFooter>
            <CancelButton onClick={() => setOpen(false)} />
            {/* محتوای دیالوگ با Portal خارج از <form> رندر می‌شود؛ پس submit واقعی
                با requestSubmit انجام می‌شود و useFormStatus همچنان pending را می‌خواند */}
            <SubmitButton
              type="button"
              variant="destructive"
              size="sm"
              pendingText="در حال حذف…"
              onClick={() => formRef.current?.requestSubmit()}
            >
              تأیید و انجام
            </SubmitButton>
          </AlertDialogFooter>
        </AlertDialogContent>
      </form>
    </AlertDialog>
  );
}
