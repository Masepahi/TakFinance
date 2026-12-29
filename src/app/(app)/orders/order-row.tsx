"use client";

import { useEffect, useMemo, useState } from "react";
import { useActionState } from "react";
import { MoreHorizontal } from "lucide-react";
import type { BadgeTone } from "@/components/ui/badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { FormError } from "@/components/ui/form-error";
import { Input } from "@/components/ui/input";
import { JalaliDateInput } from "@/components/ui/jalali-date-input";
import { NativeSelect } from "@/components/ui/native-select";
import { SubmitButton } from "@/components/ui/submit-button";
import { ConfirmActionForm } from "@/components/ui/confirm-submit";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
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

type OrderDialog = null | "payment" | "discount" | "cancel" | "date" | "delete";

export interface OrderRowOrder {
  id: string;
  type: string;
  tableNo: string | null;
  status: string;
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

/**
 * کارت سفارش با جزئیات همیشه‌روشن (بجای ردیف بازشو):
 * اقلام، پرداخت‌ها، تخفیف و یادداشت بدون کلیک دیده می‌شوند؛ عملیات در
 * پانویس کارت (پرداخت/تخفیف به‌صورت Dialog و بقیه در منوی کشویی).
 */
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
  // شناسه قابل‌فهم سفارش برای پیام‌های تأیید (به‌جای شماره سفارش فنی)
  const placedLabel = `${formatJalali(order.placedAt, { style: "short" })} ${formatTehranTime(order.placedAt)}`;
  const placeLabel = order.type === "dine_in" ? (order.tableNo ? `میز ${order.tableNo}` : "حضوری") : "بیرون‌بر";

  const [openDialog, setOpenDialog] = useState<OrderDialog>(null);
  const closeDialog = () => setOpenDialog(null);
  const canCancel = order.status !== "cancelled" && (isAdmin || order.status === "open");
  const hasMenu = canCancel || isAdmin;

  return (
    <Card as="div" className="text-sm">
      {/* سربرگ کارت: وضعیت، نوع/میز، تاریخ و منوی عملیات */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-4 sm:px-5">
        <span className="flex flex-wrap items-center gap-2">
          <Badge tone={meta.tone}>{meta.text}</Badge>
          <span className="text-xs text-muted">{placeLabel}</span>
        </span>
        <span className="flex items-center gap-1 text-xs text-muted">
          {placedLabel}
          {hasMenu ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="عملیات بیشتر"
                  className="text-muted hover:text-foreground"
                >
                  <MoreHorizontal aria-hidden />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {canCancel ? (
                  <DropdownMenuItem onSelect={() => setOpenDialog("cancel")}>
                    لغو سفارش
                  </DropdownMenuItem>
                ) : null}
                {isAdmin && order.status !== "cancelled" ? (
                  <DropdownMenuItem onSelect={() => setOpenDialog("date")}>
                    ویرایش تاریخ
                  </DropdownMenuItem>
                ) : null}
                {isAdmin ? (
                  <DropdownMenuItem
                    variant="destructive"
                    onSelect={() => setOpenDialog("delete")}
                  >
                    حذف سفارش
                  </DropdownMenuItem>
                ) : null}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
        </span>
      </div>

      {/* بدنه: اقلام، پرداخت‌ها، تخفیف و یادداشت — همه بدون کلیک معلوم‌اند */}
      <div className="space-y-2 px-4 py-3 text-xs sm:px-5">
        <ul className="space-y-1">
          {order.items.map((it) => (
            <li key={it.id} className="flex items-center justify-between gap-2">
              <span className="min-w-0 truncate">
                {it.productName} × {formatNumber(it.quantity)}
                {it.note ? <span className="text-muted"> ({it.note})</span> : null}
              </span>
              <span className="flex shrink-0 items-center gap-2">
                <span className="tabular-nums">{formatToman(it.lineTotal ?? it.quantity * it.unitPrice)}</span>
                {isAdmin && order.status !== "cancelled" ? (
                  <ConfirmActionForm
                    action={removeOrderItemAction}
                    buttonVariant="ghost"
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
          <ul className="space-y-0.5 text-muted">
            {order.payments.map((p, i) => (
              <li key={`${p.methodId}-${i}`} className="flex items-center justify-between gap-2">
                <span>پرداخت {methodName.get(p.methodId) ?? "روش"}</span>
                <span className="tabular-nums">{formatNumber(p.amount)}</span>
              </li>
            ))}
          </ul>
        ) : null}

        {Number(order.discountAmount) > 0 ? (
          <p className="text-muted">
            تخفیف: {formatToman(order.discountAmount)}
            {order.discountReason ? ` — ${order.discountReason}` : ""}
          </p>
        ) : null}

        {order.note ? <p className="text-muted">یادداشت: {order.note}</p> : null}
      </div>

      {/* پانویس: جمع نهایی + عملیات */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-3 sm:px-5">
        <div className="flex flex-wrap items-baseline gap-3">
          <span className="text-base font-bold tabular-nums text-foreground">
            {formatToman(order.total)}
          </span>
          {order.status === "open" && remaining > 0 ? (
            <span className="text-xs font-medium text-warning">
              مانده: {formatToman(remaining)}
            </span>
          ) : null}
        </div>
        <div className="flex items-center gap-2">
          {order.status === "open" ? (
            <Button size="sm" onClick={() => setOpenDialog("payment")}>
              ثبت پرداخت
            </Button>
          ) : null}
          {isAdmin && order.status === "open" ? (
            <Button variant="outline" size="sm" onClick={() => setOpenDialog("discount")}>
              تخفیف
            </Button>
          ) : null}
        </div>
      </div>

      {/* دیالوگ ثبت پرداخت */}
      <Dialog open={openDialog === "payment"} onOpenChange={(o) => !o && closeDialog()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>ثبت پرداخت — {placeLabel}</DialogTitle>
            <DialogDescription>
              {placedLabel} · مانده: {formatToman(remaining)}
            </DialogDescription>
          </DialogHeader>
          <AddPaymentForm
            embedded
            orderId={order.id}
            methods={methods}
            remaining={remaining}
            initialToken={initialPaymentToken}
            onSuccess={closeDialog}
          />
        </DialogContent>
      </Dialog>

      {/* دیالوگ تخفیف (مدیر) */}
      {isAdmin ? (
        <Dialog open={openDialog === "discount"} onOpenChange={(o) => !o && closeDialog()}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>ویرایش تخفیف — {placeLabel}</DialogTitle>
              <DialogDescription>{placedLabel}</DialogDescription>
            </DialogHeader>
            <DiscountForm
              embedded
              orderId={order.id}
              discountAmount={order.discountAmount}
              onSuccess={closeDialog}
            />
          </DialogContent>
        </Dialog>
      ) : null}

      {/* دیالوگ لغو سفارش */}
      <Dialog open={openDialog === "cancel"} onOpenChange={(o) => !o && closeDialog()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>لغو سفارش — {placeLabel}</DialogTitle>
            <DialogDescription>{placedLabel} · موجودی مواد به‌صورت خودکار برمی‌گردد.</DialogDescription>
          </DialogHeader>
          <CancelOrderForm embedded orderId={order.id} onSuccess={closeDialog} />
        </DialogContent>
      </Dialog>

      {/* دیالوگ ویرایش تاریخ (مدیر) */}
      {isAdmin ? (
        <Dialog open={openDialog === "date"} onOpenChange={(o) => !o && closeDialog()}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>ویرایش تاریخ — {placeLabel}</DialogTitle>
              <DialogDescription>{placedLabel}</DialogDescription>
            </DialogHeader>
            <OrderDateForm
              embedded
              orderId={order.id}
              placedAt={order.placedAt}
              onSuccess={closeDialog}
            />
          </DialogContent>
        </Dialog>
      ) : null}

      {/* تأیید حذف کامل سفارش (مدیر) */}
      {isAdmin ? (
        <DeleteOrderDialog
          open={openDialog === "delete"}
          onOpenChange={(o) => (o ? setOpenDialog("delete") : closeDialog())}
          orderId={order.id}
          placedLabel={placedLabel}
          placeLabel={placeLabel}
        />
      ) : null}
    </Card>
  );
}

/** ثبت پرداخت برای سفارش باز — با توکن idempotency که پس از هر نتیجه نو می‌شود */
function AddPaymentForm({
  orderId,
  methods,
  remaining,
  initialToken,
  embedded = false,
  onSuccess,
}: {
  orderId: string;
  methods: OrderMethod[];
  remaining: number;
  initialToken: string;
  embedded?: boolean;
  onSuccess?: () => void;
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
  useEffect(() => {
    if (state.success) onSuccess?.();
  }, [state, onSuccess]);

  return (
    <form
      action={formAction}
      className={embedded ? "flex flex-wrap items-end gap-2" : "flex flex-wrap items-end gap-2 rounded-lg border border-border bg-surface p-2"}
    >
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
      <SubmitButton pendingText="در حال ثبت…" size="sm">ثبت پرداخت</SubmitButton>
      <FormError message={state.error} className="w-full" />
    </form>
  );
}

/** ویرایش تخفیف سفارش (فقط مدیر) */
function DiscountForm({
  orderId,
  discountAmount,
  embedded = false,
  onSuccess,
}: {
  orderId: string;
  discountAmount: number;
  embedded?: boolean;
  onSuccess?: () => void;
}) {
  const [state, formAction] = useActionState(updateDiscountAction, initialActionState);
  useActionToast(state);
  useEffect(() => {
    if (state.success) onSuccess?.();
  }, [state, onSuccess]);

  return (
    <form
      action={formAction}
      className={embedded ? "flex flex-wrap items-end gap-2" : "flex flex-wrap items-end gap-2 rounded-lg border border-border bg-surface p-2"}
    >
      <input type="hidden" name="orderId" value={orderId} />
      <label className="text-[11px]"><span className="mb-1 block">تخفیف جدید</span>
        <Input name="discountAmount" dir="ltr" inputMode="decimal" defaultValue={discountAmount} />
      </label>
      <label className="text-[11px]"><span className="mb-1 block">دلیل</span><Input name="discountReason" /></label>
      <SubmitButton pendingText="در حال ذخیره…" variant="outline" size="sm">ذخیره تخفیف</SubmitButton>
      <FormError message={state.error} className="w-full" />
    </form>
  );
}

/** لغو سفارش با دلیل (برگشت خودکار موجودی) */
function CancelOrderForm({
  orderId,
  embedded = false,
  onSuccess,
}: {
  orderId: string;
  embedded?: boolean;
  onSuccess?: () => void;
}) {
  const [state, formAction] = useActionState(cancelOrderAction, initialActionState);
  useActionToast(state);
  useEffect(() => {
    if (state.success) onSuccess?.();
  }, [state, onSuccess]);

  return (
    <form
      action={formAction}
      className={embedded ? "flex flex-wrap items-end gap-2" : "flex flex-wrap items-end gap-2 rounded-lg border border-danger/20 bg-danger-soft/40 p-2"}
    >
      <input type="hidden" name="orderId" value={orderId} />
      <label className="min-w-[180px] flex-1 text-[11px]"><span className="mb-1 block">دلیل لغو (برگشت خودکار موجودی)</span>
        <Input name="reason" required />
      </label>
      <SubmitButton pendingText="در حال لغو…" variant="destructive" size="sm">لغو سفارش</SubmitButton>
      <FormError message={state.error} className="w-full" />
    </form>
  );
}

/** ویرایش تاریخ سفارش (فقط مدیر) — فیلد پنهان JalaliDateInput کلید میلادی می‌فرستد */
function OrderDateForm({
  orderId,
  placedAt,
  embedded = false,
  onSuccess,
}: {
  orderId: string;
  placedAt: string;
  embedded?: boolean;
  onSuccess?: () => void;
}) {
  const [state, formAction] = useActionState<ActionState, FormData>(updateOrderDateAction, initialActionState);
  useActionToast(state);
  useEffect(() => {
    if (state.success) onSuccess?.();
  }, [state, onSuccess]);

  return (
    <form
      action={formAction}
      className={embedded ? "flex flex-wrap items-end gap-2" : "flex flex-wrap items-end gap-2"}
    >
      <input type="hidden" name="orderId" value={orderId} />
      <JalaliDateInput
        name="placedDate"
        defaultValue={tehranTodayKey(new Date(placedAt))}
        label="تاریخ سفارش"
      />
      <SubmitButton pendingText="در حال ذخیره…" size="sm">ذخیره تاریخ</SubmitButton>
      <FormError message={state.error} className="w-full" />
    </form>
  );
}

/** تأیید حذف کامل سفارش (مدیر) — کنترل‌شده از منوی کشویی کارت */
function DeleteOrderDialog({
  open,
  onOpenChange,
  orderId,
  placedLabel,
  placeLabel,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orderId: string;
  placedLabel: string;
  placeLabel: string;
}) {
  const [state, formAction] = useActionState(deleteOrderAction, initialActionState);
  useActionToast(state);
  useEffect(() => {
    if (state.success) onOpenChange(false);
  }, [state, onOpenChange]);

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent size="sm">
        <AlertDialogHeader>
          <AlertDialogTitle>حذف کامل سفارش</AlertDialogTitle>
          <AlertDialogDescription>
            سفارش {placedLabel} · {placeLabel} کامل حذف شود؟
            {"\n"}
            موجودی مواد (مگر لغو‌شده) به انبار برمی‌گردد، پرداخت‌ها حذف و ماجرا در Audit ثبت می‌شود. این عملیات برگشت‌پذیر نیست.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <FormError message={state.error} />
        <AlertDialogFooter>
          <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            انصراف
          </Button>
          <form action={formAction}>
            <input type="hidden" name="orderId" value={orderId} />
            <input type="hidden" name="reason" value="حذف سفارش توسط مدیر" />
            <SubmitButton pendingText="در حال حذف…" variant="destructive" size="sm">
              حذف سفارش
            </SubmitButton>
          </form>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
