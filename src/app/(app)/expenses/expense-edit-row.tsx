"use client";

import { useEffect, useActionState, useRef, useState } from "react";
import { FormError } from "@/components/ui/form-error";
import { Input } from "@/components/ui/input";
import { JalaliDateInput } from "@/components/ui/jalali-date-input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { SubmitButton } from "@/components/ui/submit-button";
import { initialActionState, type ActionState } from "@/lib/action-state";
import { useActionToast } from "@/lib/client/action-toast";
import { EXPENSE_KIND_LABELS } from "@/lib/expenses/categories";
import { updateExpenseAction } from "./actions";

export interface ExpenseCategoryOption {
  id: string;
  name: string;
  code: string;
}

/**
 * ویرایش درجا یک هزینه (فرم داخل <details> ردیف جدول) — اکشن با useActionState:
 * خطا با FormError داخل فرم و موفقیت با toast گزارش می‌شود؛ پس از ویرایش
 * موفق فرم بسته می‌شود (مقادیر ردیف با revalidate به‌روز شده‌اند).
 */
export function ExpenseEditRow({
  expense,
  categoryCode,
  fixedCats,
  variableCats,
}: {
  expense: {
    id: string;
    title: string | null;
    amount: number;
    incurred_date: string;
    description: string | null;
  };
  categoryCode: string;
  fixedCats: ExpenseCategoryOption[];
  variableCats: ExpenseCategoryOption[];
}) {
  // پس از ویرایش موفق، فرم بسته می‌شود (DOM خارج از React) و برای همگام شدن
  // مقادیر با ردیف به‌روزشده، از نو mount می‌شود.
  const [formKey, setFormKey] = useState(0);
  const [state, formAction] = useActionState(
    async (prev: ActionState, formData: FormData) => {
      const result = await updateExpenseAction(prev, formData);
      if (result.success) setFormKey((k) => k + 1);
      return result;
    },
    initialActionState,
  );
  useActionToast(state);
  const detailsRef = useRef<HTMLDetailsElement | null>(null);

  useEffect(() => {
    if (state.success && detailsRef.current?.open) detailsRef.current.open = false;
  }, [state.success]);

  return (
    <details ref={detailsRef}>
      <summary className="cursor-pointer text-[11px] text-primary">ویرایش</summary>
      {/* تغییر مقادیر از سرور (مثلاً ویرایش همزمان) هم فرم را از نو mount می‌کند */}
      <form
        key={`${formKey}|${expense.title ?? ""}|${expense.amount}|${expense.incurred_date}|${expense.description ?? ""}|${categoryCode}`}
        action={formAction}
        className="mt-2 w-72 space-y-2 rounded-lg border border-border bg-background p-3"
      >
        <input type="hidden" name="id" value={expense.id} />
        <div className="text-[11px]">
          <Label htmlFor={`expense-title-${expense.id}`} className="mb-1 block">عنوان</Label>
          <Input
            id={`expense-title-${expense.id}`}
            name="title"
            defaultValue={expense.title ?? ""}
            required
            maxLength={120}
          />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="text-[11px]">
            <Label htmlFor={`expense-amount-${expense.id}`} className="mb-1 block">مبلغ</Label>
            <Input
              id={`expense-amount-${expense.id}`}
              name="amount"
              defaultValue={expense.amount}
              dir="ltr"
              inputMode="decimal"
              required
            />
          </div>
          <JalaliDateInput name="incurredDate" defaultValue={expense.incurred_date} label="تاریخ" />
        </div>
        <div className="text-[11px]">
          <Label htmlFor={`expense-cat-${expense.id}`} className="mb-1 block">دسته‌بندی</Label>
          <NativeSelect
            id={`expense-cat-${expense.id}`}
            name="categoryCode"
            defaultValue={categoryCode}
            className="w-full"
          >
            <optgroup label={EXPENSE_KIND_LABELS.fixed}>
              {fixedCats.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
            </optgroup>
            <optgroup label={EXPENSE_KIND_LABELS.variable}>
              {variableCats.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
            </optgroup>
          </NativeSelect>
        </div>
        <div className="text-[11px]">
          <Label htmlFor={`expense-desc-${expense.id}`} className="mb-1 block">توضیح</Label>
          <Input
            id={`expense-desc-${expense.id}`}
            name="description"
            defaultValue={expense.description ?? ""}
            maxLength={200}
          />
        </div>
        <FormError message={state.error} />
        <SubmitButton variant="secondary" size="sm" pendingText="در حال ذخیره…">
          ذخیره تغییرات
        </SubmitButton>
      </form>
    </details>
  );
}
