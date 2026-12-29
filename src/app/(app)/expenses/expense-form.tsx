"use client";

import { useActionState, useId, useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { Field, FieldLabel } from "@/components/ui/field";
import { FormError } from "@/components/ui/form-error";
import { Input } from "@/components/ui/input";
import { JalaliDateInput } from "@/components/ui/jalali-date-input";
import { NativeSelect } from "@/components/ui/native-select";
import { SubmitButton } from "@/components/ui/submit-button";
import { initialActionState, type ActionState } from "@/lib/action-state";
import { useActionToast } from "@/lib/client/action-toast";
import {
  EXPENSE_CATEGORIES,
  EXPENSE_KIND_LABELS,
  type ExpenseKind,
} from "@/lib/expenses/categories";
import { createExpenseAction } from "./actions";

/**
 * فرم ثبت هزینه: ابتدا «نوع» (ثابت/متغیر) سپس «دسته‌بندی» مربوط به آن انتخاب
 * می‌شود. تاریخ به صورت شمسی با پیش‌فرض امروز است. پاسخ اکشن با toast گزارش
 * می‌شود و پس از ثبت موفق، فرم برای ثبت هزینه بعدی پاک می‌شود.
 */
export function ExpenseForm({ today }: { today: string }) {
  // با هر ثبت موفق، فرم (شامل JalaliDateInput) از نو mount می‌شود و پاک می‌ماند
  const [formKey, setFormKey] = useState(0);
  const [state, formAction] = useActionState(
    async (prev: ActionState, formData: FormData) => {
      const result = await createExpenseAction(prev, formData);
      if (result.success) setFormKey((k) => k + 1);
      return result;
    },
    initialActionState,
  );
  useActionToast(state);

  const [kind, setKind] = useState<ExpenseKind>("variable");
  const titleId = useId();
  const kindId = useId();
  const categoryId = useId();
  const amountId = useId();
  const descriptionId = useId();
  const recurringId = useId();
  const categories = useMemo(
    () => EXPENSE_CATEGORIES.filter((c) => c.kind === kind),
    [kind],
  );

  return (
    <form
      key={formKey}
      action={formAction}
      className="space-y-3"
    >
      <Field>
        <FieldLabel htmlFor={titleId}>عنوان هزینه</FieldLabel>
        <Input id={titleId} name="title" required maxLength={120} placeholder="مثلاً خرید لیوان یکبارمصرف" />
      </Field>

      <div className="grid grid-cols-2 gap-2">
        <Field>
          <FieldLabel htmlFor={kindId}>نوع هزینه</FieldLabel>
          <NativeSelect
            id={kindId}
            className="w-full"
            value={kind}
            onChange={(event) => setKind(event.target.value as ExpenseKind)}
          >
            <option value="variable">{EXPENSE_KIND_LABELS.variable}</option>
            <option value="fixed">{EXPENSE_KIND_LABELS.fixed}</option>
          </NativeSelect>
        </Field>

        <Field>
          <FieldLabel htmlFor={categoryId}>دسته‌بندی</FieldLabel>
          <NativeSelect id={categoryId} name="categoryCode" required className="w-full">
            {categories.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </NativeSelect>
        </Field>
      </div>

      <Field>
        <FieldLabel htmlFor={amountId}>مبلغ (تومان)</FieldLabel>
        <Input
          id={amountId}
          name="amount"
          required
          dir="ltr"
          inputMode="decimal"
          placeholder="مثلاً 2500000"
        />
      </Field>

      <JalaliDateInput name="incurredDate" defaultValue={today} label="تاریخ هزینه" />

      <Field>
        <FieldLabel htmlFor={descriptionId}>توضیحات (اختیاری)</FieldLabel>
        <Input id={descriptionId} name="description" maxLength={200} placeholder="جزئیات بیشتر" />
      </Field>

      <div className="flex items-center gap-2 text-xs">
        <input type="checkbox" id={recurringId} name="isRecurring" className="accent-[var(--color-primary)]" />
        <label htmlFor={recurringId}>هزینه ماهانه تکرارشونده است</label>
      </div>

      <FormError message={state.error} />

      <SubmitButton pendingText="در حال ثبت…" className="w-full">
        <Plus className="size-4" /> ثبت هزینه
      </SubmitButton>
    </form>
  );
}
