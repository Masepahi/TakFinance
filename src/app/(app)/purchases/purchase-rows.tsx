"use client";

import { useActionState } from "react";
import { ConfirmActionForm } from "@/components/ui/confirm-submit";
import { FormError } from "@/components/ui/form-error";
import { Input } from "@/components/ui/input";
import { JalaliDateInput } from "@/components/ui/jalali-date-input";
import { NativeSelect } from "@/components/ui/native-select";
import { SubmitButton } from "@/components/ui/submit-button";
import { initialActionState } from "@/lib/action-state";
import { useActionToast } from "@/lib/client/action-toast";
import { formatNumber, formatToman } from "@/lib/format/numbers";
import {
  deletePurchaseAction,
  deletePurchaseReturnAction,
  returnPurchaseItemAction,
  updatePurchaseDetailsAction,
  updatePurchaseReturnAction,
} from "./actions";

const UNIT: Record<string, string> = { g: "گرم", ml: "میلی‌لیتر", unit: "عدد" };
const unitLabel = (unit: string) => UNIT[unit] ?? unit;

/** روش‌های پرداخت فعال برای انتخاب در فرم‌ها */
export interface PurchaseMethodOption { id: string; name: string; }

/** ردیف قلم قابل برگشت — ثبت برگشت از خرید (فقط مدیر) */
export function ReturnableItemRow({
  itemId,
  ingredientName,
  unit,
  quantity,
  remaining,
  unitPrice,
  invoiceNo,
  invoiceDate,
}: {
  itemId: string;
  ingredientName: string;
  unit: string;
  /** مقدار خریداری‌شدهٔ اولیهٔ این قلم */
  quantity: number;
  /** مقدار باقیمانده قابل برگشت */
  remaining: number;
  unitPrice: number;
  invoiceNo: string | null;
  invoiceDate: string;
}) {
  const [state, formAction] = useActionState(returnPurchaseItemAction, initialActionState);
  useActionToast(state);

  return (
    <details className="rounded-lg border border-border bg-background px-3 py-2 text-xs">
      <summary className="flex cursor-pointer flex-wrap justify-between gap-2">
        <span className="font-medium">{ingredientName} — {formatNumber(remaining)} {unitLabel(unit)} قابل برگشت</span>
        <span className="text-muted">
          مبلغ خرید: {formatToman(quantity * unitPrice)} ({formatToman(unitPrice)} هر {unitLabel(unit)}) · فاکتور {invoiceNo ?? "—"} · {invoiceDate}
        </span>
      </summary>
      <form action={formAction} className="mt-2 flex flex-wrap items-end gap-2">
        <input type="hidden" name="itemId" value={itemId} />
        <label className="text-[11px]"><span className="mb-1 block">مقدار برگشتی ({unitLabel(unit)})</span><Input name="quantity" dir="ltr" inputMode="decimal" defaultValue={remaining} /></label>
        <label className="min-w-[160px] flex-1 text-[11px]"><span className="mb-1 block">دلیل برگشت</span><Input name="reason" required placeholder="مثلاً مرجوعی به تأمین‌کننده" /></label>
        <SubmitButton pendingText="در حال ثبت…" variant="destructive" size="xs">ثبت برگشت</SubmitButton>
        <FormError message={state.error} className="w-full" />
      </form>
    </details>
  );
}

/** ردیف برگشت ثبت‌شده — اصلاح مقدار یا لغو کامل برگشت (فقط مدیر) */
export function ReturnedItemRow({
  itemId,
  ingredientName,
  unit,
  returned,
  returnedTotal,
  itemTotal,
  invoiceNo,
}: {
  itemId: string;
  ingredientName: string;
  unit: string;
  returned: number;
  /** مبلغ برگشت (returned × unit_price) */
  returnedTotal: number;
  /** مبلغ کل قلم خرید (quantity × unit_price) */
  itemTotal: number;
  invoiceNo: string | null;
}) {
  const [state, formAction] = useActionState(updatePurchaseReturnAction, initialActionState);
  useActionToast(state);

  return (
    <details className="rounded-lg border border-border bg-background px-3 py-2 text-xs">
      <summary className="flex cursor-pointer flex-wrap justify-between gap-2">
        <span className="font-medium">
          {ingredientName} — {formatNumber(returned)} {unitLabel(unit)} برگشت شد
          <span className="ms-2 text-muted">مبلغ برگشت: {formatToman(returnedTotal)}</span>
        </span>
        <span className="text-muted">مبلغ خرید قلم: {formatToman(itemTotal)} · فاکتور {invoiceNo ?? "—"}</span>
      </summary>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        <form action={formAction} className="space-y-2 rounded-lg border border-border bg-background p-2.5">
          <input type="hidden" name="itemId" value={itemId} />
          <label className="block"><span className="mb-1 block font-medium">مقدار برگشت (مجموع نهایی)</span>
            <Input name="quantity" dir="ltr" inputMode="decimal" defaultValue={returned} required />
          </label>
          <label className="block"><span className="mb-1 block font-medium">دلیل اصلاح</span>
            <Input name="reason" required placeholder="مثلاً اشتباه در ثبت مقدار" />
          </label>
          <SubmitButton pendingText="در حال ذخیره…" variant="outline" size="xs">ذخیره اصلاح برگشت</SubmitButton>
          <FormError message={state.error} className="w-full" />
        </form>
        <div className="space-y-1.5 rounded-lg border border-border bg-background p-2.5">
          <p className="text-[11px] leading-5 text-muted">
            کم کردن مقدار = بازگشت بخشی از کالا به فاکتور و موجودی؛ بیشتر کردن = برگشت بیشتر. «لغو برگشت» کل برگشت این قلم را برمی‌گرداند.
          </p>
          <ConfirmActionForm
            action={deletePurchaseReturnAction}
            buttonVariant="destructive"
            buttonSize="xs"
            confirmMessage={`کل برگشت ${formatNumber(returned)} ${unitLabel(unit)} از «${ingredientName}» لغو شود؟\n\nکالا به موجودی انبار برمی‌گردد، میانگین بهای ماده و مبلغ فاکتور خرید اصلاح و ماجرا در Audit ثبت می‌شود.`}
            fields={{ itemId, reason: "انصراف کامل برگشت توسط مدیر" }}
          >
            لغو برگشت
          </ConfirmActionForm>
        </div>
      </div>
    </details>
  );
}

/** عملیات ردیف تاریخچه خرید — ویرایش مشخصات فاکتور و حذف خرید (فقط مدیر) */
export function PurchaseRowActions({
  purchase,
  methods,
  invoiceLabel,
  amountLabel,
}: {
  purchase: {
    id: string;
    purchaseDate: string;
    invoiceNo: string | null;
    note: string | null;
    paidAmount: number;
    paymentMethodId: string | null;
  };
  methods: PurchaseMethodOption[];
  /** برچسب تاریخ فاکتور (شمسی) برای پیام تأیید حذف */
  invoiceLabel: string;
  /** برچسب مبلغ نهایی فاکتور برای پیام تأیید حذف */
  amountLabel: string;
}) {
  const [state, formAction] = useActionState(updatePurchaseDetailsAction, initialActionState);
  useActionToast(state);

  return (
    <div className="flex flex-col items-start gap-1.5">
      <details>
        <summary className="cursor-pointer text-[11px] text-primary">ویرایش مشخصات</summary>
        <form action={formAction} className="mt-2 w-72 space-y-2 rounded-lg border border-border bg-background p-3 text-[11px]">
          <input type="hidden" name="purchaseId" value={purchase.id} />
          <div className="block"><span className="mb-1 block font-medium">تاریخ خرید</span>
            <JalaliDateInput name="purchaseDate" defaultValue={purchase.purchaseDate} label="" />
          </div>
          <label className="block"><span className="mb-1 block font-medium">شماره فاکتور</span>
            <Input name="invoiceNo" defaultValue={purchase.invoiceNo ?? ""} maxLength={60} />
          </label>
          <label className="block"><span className="mb-1 block font-medium">یادداشت</span>
            <Input name="note" defaultValue={purchase.note ?? ""} maxLength={300} />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="block"><span className="mb-1 block font-medium">مبلغ پرداختی</span>
              <Input name="paidAmount" defaultValue={purchase.paidAmount} dir="ltr" inputMode="decimal" />
            </label>
            <label className="block"><span className="mb-1 block font-medium">روش پرداخت</span>
              <NativeSelect name="paymentMethodId" defaultValue={purchase.paymentMethodId ?? ""} className="w-full">
                <option value="">بدون پرداخت</option>
                {methods.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </NativeSelect>
            </label>
          </div>
          <SubmitButton pendingText="در حال ذخیره…" variant="outline" size="xs">ذخیره مشخصات</SubmitButton>
          <FormError message={state.error} className="w-full" />
        </form>
      </details>
      <ConfirmActionForm
        action={deletePurchaseAction}
        buttonVariant="destructive"
        buttonSize="xs"
        confirmMessage={`خرید «${purchase.invoiceNo ?? invoiceLabel}» به مبلغ ${amountLabel} حذف شود؟\n\nباقیمانده اقلام از موجودی انبار کسر و میانگین بهای مواد اصلاح می‌شود. این عملیات با تأیید نهایی انجام و در Audit ثبت می‌شود.`}
        fields={{ purchaseId: purchase.id, reason: "حذف از تاریخچه توسط مدیر" }}
      >
        حذف
      </ConfirmActionForm>
    </div>
  );
}
