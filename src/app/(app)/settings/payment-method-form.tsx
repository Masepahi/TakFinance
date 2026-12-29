"use client";

import { useActionState } from "react";
import { Plus } from "lucide-react";
import { initialActionState } from "@/lib/action-state";
import { Field, FieldLabel } from "@/components/ui/field";
import { FormError } from "@/components/ui/form-error";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { createPaymentMethodAction } from "./actions";

/** فرم افزودن روش پرداخت جدید. */
export function PaymentMethodForm() {
  const [state, formAction, pending] = useActionState(
    createPaymentMethodAction,
    initialActionState,
  );

  return (
    <form action={formAction} noValidate className="space-y-4">
      <Field>
        <FieldLabel htmlFor="payment-name">عنوان روش پرداخت</FieldLabel>
        <Input
          id="payment-name"
          name="name"
          type="text"
          required
          maxLength={40}
          placeholder="مثلاً کیف پول"
        />
      </Field>

      <FormError message={state.error} />

      <SubmitButton
        variant="default"
        size="lg"
        disabled={pending}
        pendingText="در حال افزودن…"
      >
        <Plus aria-hidden className="h-4 w-4" />
        افزودن روش پرداخت
      </SubmitButton>
    </form>
  );
}
