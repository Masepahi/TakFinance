"use client";

import { useActionState } from "react";
import { Save } from "lucide-react";
import { initialActionState } from "@/lib/action-state";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { FormError } from "@/components/ui/form-error";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SubmitButton } from "@/components/ui/submit-button";
import { updateSettingsAction } from "./actions";

/**
 * فرم اطلاعات پایه کافه. مقادیر اولیه از سرور می‌آیند و ذخیره با Server Action
 * انجام می‌شود؛ نتیجه با toast (useActionToast در اکشن فرم) اطلاع داده می‌شود.
 */
export function SettingsForm({
  cafeName,
  lowStockAlert,
}: {
  cafeName: string;
  lowStockAlert: boolean;
}) {
  const [state, formAction, pending] = useActionState(
    updateSettingsAction,
    initialActionState,
  );

  return (
    <form action={formAction} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field>
          <FieldLabel htmlFor="settings-cafe-name">نام کافه</FieldLabel>
          <Input
            id="settings-cafe-name"
            name="cafeName"
            type="text"
            required
            defaultValue={cafeName}
            maxLength={80}
          />
        </Field>

        <Field>
          <FieldLabel htmlFor="settings-timezone">منطقه زمانی گزارش‌ها</FieldLabel>
          <Input
            id="settings-timezone"
            type="text"
            value="وقت تهران"
            readOnly
            aria-describedby="settings-timezone-hint"
            className="bg-background text-muted"
          />
          <FieldDescription id="settings-timezone-hint">
            ثابت روی وقت تهران؛ مرز روز و تاریخ جلالی بر همین اساس محاسبه می‌شود.
          </FieldDescription>
        </Field>
      </div>

      <Label className="flex items-start gap-2.5 rounded-lg border border-border bg-background px-3 py-2.5">
        <Checkbox
          name="lowStockAlert"
          defaultChecked={lowStockAlert}
          className="mt-0.5"
        />
        <span className="text-start">
          <span className="block text-sm font-medium text-foreground">
            فعال بودن اعلان کمبود موجودی
          </span>
          <span className="mt-0.5 block text-xs text-muted">
            وقتی موجودی یک ماده به حد هشدار برسد، در داشبورد و انبار هشدار نشان داده می‌شود.
          </span>
        </span>
      </Label>

      <FormError message={state.error} />

      <SubmitButton
        variant="default"
        size="lg"
        disabled={pending}
        pendingText="در حال ذخیره…"
      >
        <Save aria-hidden className="h-4 w-4" />
        ذخیره تنظیمات
      </SubmitButton>
    </form>
  );
}
