"use client";

import { useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { JalaliDateInput } from "@/components/ui/jalali-date-input";
import { SubmitButton } from "@/components/ui/submit-button";
import {
  EXPENSE_CATEGORIES,
  EXPENSE_KIND_LABELS,
  type ExpenseKind,
} from "@/lib/expenses/categories";
import { createExpenseAction } from "./actions";

const inputCls = "w-full rounded-lg border border-border-strong bg-surface px-2.5 py-1.5 text-sm text-foreground focus:border-primary focus:outline-none";

/**
 * فرم ثبت هزینه: ابتدا «نوع» (ثابت/متغیر) سپس «دسته‌بندی» مربوط به آن انتخاب
 * می‌شود. تاریخ به صورت شمسی با پیش‌فرض امروز است.
 */
export function ExpenseForm({ today }: { today: string }) {
  const [kind, setKind] = useState<ExpenseKind>("variable");
  const categories = useMemo(
    () => EXPENSE_CATEGORIES.filter((c) => c.kind === kind),
    [kind],
  );

  return (
    <form action={createExpenseAction} className="space-y-2.5">
      <label className="block text-xs">
        <span className="mb-1 block font-medium">عنوان هزینه</span>
        <input name="title" required maxLength={120} placeholder="مثلاً خرید لیوان یکبارمصرف" className={inputCls} />
      </label>

      <label className="block text-xs">
        <span className="mb-1 block font-medium">نوع هزینه</span>
        <select
          value={kind}
          onChange={(event) => setKind(event.target.value as ExpenseKind)}
          className={inputCls}
        >
          <option value="variable">{EXPENSE_KIND_LABELS.variable}</option>
          <option value="fixed">{EXPENSE_KIND_LABELS.fixed}</option>
        </select>
      </label>

      <label className="block text-xs">
        <span className="mb-1 block font-medium">دسته‌بندی</span>
        <select name="categoryCode" required className={inputCls}>
          {categories.map((c) => (
            <option key={c.code} value={c.code}>
              {c.name}
            </option>
          ))}
        </select>
      </label>

      <label className="block text-xs">
        <span className="mb-1 block font-medium">مبلغ (تومان)</span>
        <input name="amount" required dir="ltr" inputMode="decimal" placeholder="مثلاً 2500000" className={inputCls} />
      </label>

      <JalaliDateInput name="incurredDate" defaultValue={today} label="تاریخ هزینه" />

      <label className="block text-xs">
        <span className="mb-1 block font-medium">توضیحات (اختیاری)</span>
        <input name="description" maxLength={200} placeholder="جزئیات بیشتر" className={inputCls} />
      </label>

      <label className="flex items-center gap-2 text-xs">
        <input type="checkbox" name="isRecurring" className="accent-[var(--color-primary)]" />
        هزینه ماهانه تکرارشونده است
      </label>

      <SubmitButton pendingText="در حال ثبت…" className="w-full rounded-lg bg-primary px-4 py-2 text-xs font-medium text-primary-fg hover:bg-primary-hover">
        <Plus className="h-4 w-4" /> ثبت هزینه
      </SubmitButton>
    </form>
  );
}
