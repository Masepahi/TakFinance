"use client";

import { useMemo } from "react";
import { useActionState } from "react";
import type { BadgeTone } from "@/components/ui/badge";
import { Badge } from "@/components/ui/badge";
import { FormError } from "@/components/ui/form-error";
import { Input } from "@/components/ui/input";
import { JalaliDateInput } from "@/components/ui/jalali-date-input";
import { NativeSelect } from "@/components/ui/native-select";
import { SubmitButton } from "@/components/ui/submit-button";
import { ConfirmActionForm } from "@/components/ui/confirm-submit";
import { initialActionState, type ActionState } from "@/lib/action-state";
import { useActionToast } from "@/lib/client/action-toast";
import { formatJalali, formatTehranTime } from "@/lib/date/jalali";
import { tehranTodayKey } from "@/lib/date/range";
import { formatNumber, formatToman } from "@/lib/format/numbers";
import type { OrderMethod } from "./order-form";
import {
  addPaymentAction,
  cancelOrderAction,
  deleteOrderAction,
  removeOrderItemAction,
  updateDiscountAction,
  updateOrderDateAction,
} from "./actions";

const STATUS_LABEL: Record<string, { text: string; tone: BadgeTone }> = {
  open: { text: "باز", tone: "warning" },
  paid: { text: "پرداخت‌شده", tone: "success" },
  cancelled: { text: "لغو‌شده", tone: "danger" },
};

export interface OrderRowOrder {
  id: string;
  orderNo: string;
  type: string;
  tableNo: string | null;
  status: string;
  /** نام ثبت‌کننده (فقط برای نمایش؛ تغییر آن در UI ممکن نیست) */
  createdByName: string | null;
  total: number;
  discountAmount: number;
  discountReason: string | null;
  note: string | null;
  placedAt: string;
  items: Array<{
    id: string;
    productName: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number | null;
    note: string | null;
  }>;
  payments: Array<{ methodId: string; amount: number }>;
}

/** یک ردیف سفارش با جزئیات بازشو و فرم‌های پرداخت/تخفیف/لغو/تاریخ/حذف (کلاینت) */
export function OrderRow({
  order,
  methods,
  isAdmin,
  initialPaymentToken,
}: {
  order: OrderRowOrder;
  methods: OrderMethod[];
  isAdmin: boolean;
  /** توکن idempotency پرداخت — هر رندر سرور تازه می‌شود (سازگار با SSR) */
  initialPaymentToken: string;
}) {
  const meta = STATUS_LABEL[order.status] ?? { text: order.status, tone: "neutral" as BadgeTone };
  const methodName = new Map(methods.map((m) => [m.id, m.name]));
  const remaining = Math.max(
    Number(order.total) - order.payments.reduce((s, p) => s + Number(p.amount), 0),
    0,
  );

  return (
    <details className="rounded-lg border border-border bg-background px-3 py-2 text-sm">
      <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2">
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-semibold" dir="ltr">{order.orderNo}</span>
          <Badge tone={meta.tone}>{meta.text}</Badge>
          <span className="text-xs text-muted">
            {order.type === "dine_in" ? `حضوری${order.tableNo ? ` · میز ${order.tableNo}` : ""}` : "بیرون‌بر"}
          </span>
          {isAdmin && order.createdByName ? <span className="text-xs text-muted">ثبت: {order.createdByName}</span> : null}
        </span>
        <span className="flex flex-wrap items-center gap-2 text-xs text-muted">
          <span>{formatJalali(order.placedAt, { style: "short" })} {formatTehranTime(order.placedAt)}</span>
          <span className="font-semibold text-foreground">{formatToman(order.total)}</span>
        </span>
      </summary>
      <div className="mt-2 space-y-2 border-t border-border pt-2 text-xs">
        <ul className="space-y-1">
          {order.items.map((it) => (
            <li key={it.id} className="flex items-center justify-between gap-2">
              <span>{it.productName} × {formatNumber(it.quantity)}{it.note ? ` (${it.note})` : ""}</span>
              <span className="flex items-center gap-2">
                <span>{formatToman(it.lineTotal ?? it.quantity * it.unitPrice)}</span>
                {isAdmin && order.status !== "cancelled" ? (
                  <ConfirmActionForm
                    action={removeOrderItemAction}
                    buttonVariant="destructive"
                    buttonSize="xs"
                    confirmMessage={`قلم «${it.productName}» × ${formatNumber(it.quantity)} از این سفارش حذف شود؟\n\nموجودی مواد آن به انبار برمی‌گردد و مبلغ سفارش کم می‌شود؛ اگر سفارش کامل پرداخت شده باشد، مازاد پرداختی به‌صورت خودکار از آخرین پرداخت‌ها کسر و در Audit ثبت می‌شود.`}
                    fields={{ orderId: order.id, itemId: it.id, reason: "حذف قلم از سفارش توسط مدیر" }}
                  >
                    حذف قلم
                  </ConfirmActionForm>
                ) : null}
              </span>
            </li>
          ))}
        </ul>
        {order.payments.length > 0 ? (
          <p className="text-muted">
            پرداخت‌ها: {order.payments.map((p) => `${methodName.get(p.methodId) ?? "روش"} ${formatNumber(p.amount)} تومان`).join(" · ")}
          </p>
        ) : null}
        {order.note ? <p className="text-muted">یادداشت: {order.note}</p> : null}
        {Number(order.discountAmount) > 0 ? (
          <p className="text-muted">
            تخفیف: {formatToman(order.discountAmount)}{order.discountReason ? ` — ${order.discountReason}` : ""}
          </p>
        ) : null}
        {order.status === "open" ? (
          <div className="grid gap-2 sm:grid-cols-2">
            <AddPaymentForm orderId={order.id} methods={methods} remaining={remaining} initialToken={initialPaymentToken} />
            {isAdmin ? <DiscountForm orderId={order.id} discountAmount={order.discountAmount} /> : null}
          </div>
        ) : null}
        {order.status !== "cancelled" && (isAdmin || order.status === "open") ? (
          <CancelOrderForm orderId={order.id} />
        ) : null}
        {isAdmin ? (
          <div className="mt-2 flex flex-wrap items-end gap-2 rounded-lg border border-border bg-surface p-2">
            {order.status !== "cancelled" ? <OrderDateForm orderId={order.id} placedAt={order.placedAt} /> : (
              <p className="text-[11px] text-muted">سفارش لغو شده؛ فقط حذف کامل امکان‌پذیر است.</p>
            )}
            <ConfirmActionForm
              action={deleteOrderAction}
              buttonVariant="destructive"
              buttonSize="xs"
              confirmMessage={`سفارش ${order.orderNo} کامل حذف شود؟\n\nموجودی مواد (مگر لغو‌شده) به انبار برمی‌گردد، پرداخت‌ها حذف و ماجرا در Audit ثبت می‌شود. این عملیات برگشت‌پذیر نیست.`}
              fields={{ orderId: order.id, reason: "حذف سفارش توسط مدیر" }}
            >
              حذف سفارش
            </ConfirmActionForm>
          </div>
        ) : null}
      </div>
    </details>
  );
}

/** ثبت پرداخت برای سفارش باز — با توکن idempotency که پس از هر نتیجه نو می‌شود */
function AddPaymentForm({
  orderId,
  methods,
  remaining,
  initialToken,
}: {
  orderId: string;
  methods: OrderMethod[];
  remaining: number;
  initialToken: string;
}) {
  const [state, formAction] = useActionState(addPaymentAction, initialActionState);
  useActionToast(state);
  // مقدار اولیه توکن از سرور می‌آید (سازگار با SSR) و پس از هر نتیجهٔ اکشن
  // تازه می‌شود تا پرداخت بعدیِ همان سفارش باز اشتباً با درخواست قبلی
  // (idempotency) یکی گرفته نشود
  const clientToken = useMemo(
    () => (state === initialActionState ? initialToken : crypto.randomUUID()),
    [state, initialToken],
  );

  return (
    <form action={formAction} className="flex flex-wrap items-end gap-2 rounded-lg border border-border bg-surface p-2">
      <input type="hidden" name="orderId" value={orderId} />
      <input type="hidden" name="clientToken" value={clientToken} />
      <label className="text-[11px]"><span className="mb-1 block">روش پرداخت</span>
        <NativeSelect name="methodId">
          {methods.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </NativeSelect>
      </label>
      <label className="text-[11px]"><span className="mb-1 block">مبلغ (مانده: {formatNumber(remaining)})</span>
        <Input name="amount" dir="ltr" inputMode="decimal" defaultValue={remaining} />
      </label>
      <SubmitButton pendingText="در حال ثبت…" size="xs">ثبت پرداخت</SubmitButton>
      <FormError message={state.error} className="w-full" />
    </form>
  );
}

/** ویرایش تخفیف سفارش (فقط مدیر) */
function DiscountForm({ orderId, discountAmount }: { orderId: string; discountAmount: number }) {
  const [state, formAction] = useActionState(updateDiscountAction, initialActionState);
  useActionToast(state);

  return (
    <form action={formAction} className="flex flex-wrap items-end gap-2 rounded-lg border border-border bg-surface p-2">
      <input type="hidden" name="orderId" value={orderId} />
      <label className="text-[11px]"><span className="mb-1 block">تخفیف جدید</span>
        <Input name="discountAmount" dir="ltr" inputMode="decimal" defaultValue={discountAmount} />
      </label>
      <label className="text-[11px]"><span className="mb-1 block">دلیل</span><Input name="discountReason" /></label>
      <SubmitButton pendingText="در حال ذخیره…" variant="outline" size="xs">ذخیره تخفیف</SubmitButton>
      <FormError message={state.error} className="w-full" />
    </form>
  );
}

/** لغو سفارش با دلیل (برگشت خودکار موجودی) */
function CancelOrderForm({ orderId }: { orderId: string }) {
  const [state, formAction] = useActionState(cancelOrderAction, initialActionState);
  useActionToast(state);

  return (
    <form action={formAction} className="flex flex-wrap items-end gap-2 rounded-lg border border-danger/20 bg-danger-soft/40 p-2">
      <input type="hidden" name="orderId" value={orderId} />
      <label className="min-w-[180px] flex-1 text-[11px]"><span className="mb-1 block">دلیل لغو (برگشت خودکار موجودی)</span>
        <Input name="reason" required />
      </label>
      <SubmitButton pendingText="در حال لغو…" variant="destructive" size="xs">لغو سفارش</SubmitButton>
      <FormError message={state.error} className="w-full" />
    </form>
  );
}

/** ویرایش تاریخ سفارش (فقط مدیر) — فیلد پنهان JalaliDateInput کلید میلادی می‌فرستد */
function OrderDateForm({ orderId, placedAt }: { orderId: string; placedAt: string }) {
  const [state, formAction] = useActionState<ActionState, FormData>(updateOrderDateAction, initialActionState);
  useActionToast(state);

  return (
    <form action={formAction} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="orderId" value={orderId} />
      <JalaliDateInput
        name="placedDate"
        defaultValue={tehranTodayKey(new Date(placedAt))}
        label="تاریخ سفارش"
      />
      <SubmitButton pendingText="در حال ذخیره…" size="xs">ذخیره تاریخ</SubmitButton>
      <FormError message={state.error} className="w-full" />
    </form>
  );
}
