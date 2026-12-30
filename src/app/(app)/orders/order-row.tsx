"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useActionState } from "react";
import { Minus, MoreHorizontal, Plus } from "lucide-react";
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
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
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
import { toast } from "sonner";
import { formatJalali, formatTehranTime } from "@/lib/date/jalali";
import { tehranTodayKey } from "@/lib/date/range";
import { formatNumber, formatToman } from "@/lib/format/numbers";
import type { OrderMethod } from "./order-form";
import {
  addOrderItemAction,
  addPaymentAction,
  cancelOrderAction,
  deleteOrderAction,
  removeOrderItemAction,
  updateDiscountAction,
  updateOrderDateAction,
  updateOrderPaymentAction,
} from "./actions";

const STATUS_LABEL: Record<string, { text: string; tone: BadgeTone }> = {
  open: { text: "باز", tone: "warning" },
  paid: { text: "پرداخت‌شده", tone: "success" },
  cancelled: { text: "لغو‌شده", tone: "danger" },
};

type OrderDialog = null | "payment" | "discount" | "cancel" | "date" | "delete" | "payment-edit";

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
  payments: Array<{ id: string; methodId: string; amount: number }>;
}

export interface OrderProductOption {
  id: string;
  name: string;
  price: number;
}

/**
 * کارت سفارش با جزئیات همیشه‌روشن:
 * اقلام با دکمهٔ − قابل حذف‌اند (مدیر) و دکمهٔ + پیکر جست‌وجودار برای افزودن
 * قلم باز می‌کند؛ روی هر پرداخت کلیک شود روش/مبلغش قابل ویرایش است (مدیر).
 * عملیات کم‌استفاده در منوی کشویی سربرگ.
 */
export function OrderRow({
  order,
  methods,
  products = [],
  isAdmin,
  initialPaymentToken,
}: {
  order: OrderRowOrder;
  methods: OrderMethod[];
  products?: OrderProductOption[];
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
  const [editingPaymentId, setEditingPaymentId] = useState<string | null>(null);
  const closeDialog = () => setOpenDialog(null);
  const canCancel = order.status !== "cancelled" && (isAdmin || order.status === "open");
  const hasMenu = canCancel || isAdmin;
  const editablePayments = isAdmin && order.status !== "cancelled";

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
              <DropdownMenuContent align="end" className="w-40">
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
                    buttonSize="icon-sm"
                    confirmMessage={`قلم «${it.productName}» × ${formatNumber(it.quantity)} از این سفارش حذف شود؟\n\nموجودی مواد آن به انبار برمی‌گردد و مبلغ سفارش کم می‌شود؛ اگر سفارش کامل پرداخت شده باشد، مازاد پرداختی به‌صورت خودکار از آخرین پرداخت‌ها کسر و در Audit ثبت می‌شود.`}
                    fields={{ orderId: order.id, itemId: it.id, reason: "حذف قلم از سفارش توسط مدیر" }}
                  >
                    <Minus aria-hidden className="size-3.5" />
                    <span className="sr-only">حذف قلم</span>
                  </ConfirmActionForm>
                ) : null}
              </span>
            </li>
          ))}
        </ul>

        {/* افزودن قلم با پیکر جست‌وجودار (فقط مدیر) */}
        {isAdmin && order.status !== "cancelled" ? (
          <AddItemPicker orderId={order.id} products={products} />
        ) : null}

        {order.payments.length > 0 ? (
          <ul className="space-y-0.5 text-muted">
            {order.payments.map((p) => {
              const editable = editablePayments;
              return (
                <li key={p.id}>
                  <button
                    type="button"
                    disabled={!editable}
                    onClick={() => {
                      setEditingPaymentId(p.id);
                      setOpenDialog("payment-edit");
                    }}
                    className={`flex w-full items-center justify-between gap-2 rounded px-1.5 py-1 text-start ${editable ? "cursor-pointer hover:bg-muted hover:text-foreground" : "cursor-default"}`}
                    aria-label={editable ? "ویرایش این پرداخت" : undefined}
                  >
                    <span>
                      پرداخت {methodName.get(p.methodId) ?? "روش"}
                      {editable ? <span className="text-[10px]"> · ویرایش</span> : null}
                    </span>
                    <span className="tabular-nums">{formatNumber(p.amount)}</span>
                  </button>
                </li>
              );
            })}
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

      {/* پانویس: مبلغ کل + عملیات */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-3 sm:px-5">
        <div className="flex flex-wrap items-baseline gap-3">
          <span className="text-[11px] font-medium text-muted">مبلغ کل</span>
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
            orderId={order.id}
            methods={methods}
            remaining={remaining}
            initialToken={initialPaymentToken}
            onSuccess={closeDialog}
          />
        </DialogContent>
      </Dialog>

      {/* دیالوگ ویرایش یک پرداخت (مدیر) */}
      {editablePayments ? (
        <Dialog open={openDialog === "payment-edit"} onOpenChange={(o) => !o && closeDialog()}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>ویرایش پرداخت — {placeLabel}</DialogTitle>
              <DialogDescription>{placedLabel}</DialogDescription>
            </DialogHeader>
            <EditPaymentForm
              orderId={order.id}
              payment={order.payments.find((p) => p.id === editingPaymentId) ?? null}
              methods={methods}
              onSuccess={closeDialog}
            />
          </DialogContent>
        </Dialog>
      ) : null}

      {/* دیالوگ تخفیف (مدیر) */}
      {isAdmin ? (
        <Dialog open={openDialog === "discount"} onOpenChange={(o) => !o && closeDialog()}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>ویرایش تخفیف — {placeLabel}</DialogTitle>
              <DialogDescription>{placedLabel}</DialogDescription>
            </DialogHeader>
            <DiscountForm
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
          <CancelOrderForm orderId={order.id} onSuccess={closeDialog} />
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

/** پیکر افزودن قلم: دکمهٔ + با پاپ‌اور جست‌وجوی محصول (فقط مدیر) */
function AddItemPicker({
  orderId,
  products,
}: {
  orderId: string;
  products: OrderProductOption[];
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [pending, startTransition] = useTransition();

  const visible = useMemo(() => {
    const q = query.trim();
    return products.filter((p) => !q || p.name.includes(q));
  }, [products, query]);

  const pick = (productId: string) => {
    const formData = new FormData();
    formData.append("orderId", orderId);
    formData.append("productId", productId);
    formData.append("quantity", "1");
    formData.append("reason", "افزودن قلم به سفارش توسط مدیر");
    startTransition(async () => {
      const result = await addOrderItemAction(initialActionState, formData);
      if (result.error) {
        toast.error(result.error);
      } else {
        toast.success(result.success ?? "قلم به سفارش اضافه شد.");
        setOpen(false);
        setQuery("");
      }
    });
  };

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setQuery("");
      }}
    >
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={pending}
          aria-busy={pending}
          aria-label="افزودن قلم"
        >
          <Plus aria-hidden className="size-3.5" /> افزودن قلم
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-72 p-0" align="end">
        <div className="border-b border-border p-2">
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="جست‌وجوی محصول…"
            aria-label="جست‌وجوی محصول"
            autoFocus
          />
        </div>
        <ul className="max-h-64 overflow-y-auto p-1">
          {visible.length === 0 ? (
            <li className="px-3 py-4 text-center text-xs text-muted">محصولی یافت نشد.</li>
          ) : (
            visible.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => pick(p.id)}
                  className="flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-xs hover:bg-muted disabled:opacity-50"
                >
                  <span className="min-w-0 truncate">{p.name}</span>
                  <span className="shrink-0 tabular-nums text-muted">{formatToman(p.price)}</span>
                </button>
              </li>
            ))
          )}
        </ul>
        {pending ? <p className="px-3 pb-2 text-[11px] text-muted">در حال افزودن…</p> : null}
      </PopoverContent>
    </Popover>
  );
}

/** ثبت پرداخت برای سفارش باز — با توکن idempotency که پس از هر نتیجه نو می‌شود */
function AddPaymentForm({
  orderId,
  methods,
  remaining,
  initialToken,
  onSuccess,
}: {
  orderId: string;
  methods: OrderMethod[];
  remaining: number;
  initialToken: string;
  onSuccess?: () => void;
}) {
  const [state, formAction] = useActionState(addPaymentAction, initialActionState);
  useActionToast(state);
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
      className="flex flex-wrap items-end gap-2"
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

/** ویرایش روش/مبلغ یک پرداخت ثبت‌شده (فقط مدیر) */
function EditPaymentForm({
  orderId,
  payment,
  methods,
  onSuccess,
}: {
  orderId: string;
  payment: { id: string; methodId: string; amount: number } | null;
  methods: OrderMethod[];
  onSuccess?: () => void;
}) {
  const [state, formAction] = useActionState(updateOrderPaymentAction, initialActionState);
  useActionToast(state);
  useEffect(() => {
    if (state.success) onSuccess?.();
  }, [state, onSuccess]);

  if (!payment) {
    return <p className="text-xs text-muted">این پرداخت دیگر موجود نیست.</p>;
  }

  return (
    <form
      action={formAction}
      className="flex flex-wrap items-end gap-2"
    >
      <input type="hidden" name="orderId" value={orderId} />
      <input type="hidden" name="paymentId" value={payment.id} />
      <label className="text-[11px]"><span className="mb-1 block">روش پرداخت</span>
        <NativeSelect name="methodId" defaultValue={payment.methodId}>
          {methods.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </NativeSelect>
      </label>
      <label className="text-[11px]"><span className="mb-1 block">مبلغ</span>
        <Input name="amount" dir="ltr" inputMode="decimal" defaultValue={payment.amount} />
      </label>
      <SubmitButton pendingText="در حال ذخیره…" size="sm">ذخیره پرداخت</SubmitButton>
      <FormError message={state.error} className="w-full" />
    </form>
  );
}

/** ویرایش تخفیف سفارش (فقط مدیر) */
function DiscountForm({
  orderId,
  discountAmount,
  onSuccess,
}: {
  orderId: string;
  discountAmount: number;
  onSuccess?: () => void;
}) {
  const [state, formAction] = useActionState(updateDiscountAction, initialActionState);
  useActionToast(state);
  useEffect(() => {
    if (state.success) onSuccess?.();
  }, [state, onSuccess]);

  return (
    <form action={formAction} className="flex flex-wrap items-end gap-2">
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
  onSuccess,
}: {
  orderId: string;
  onSuccess?: () => void;
}) {
  const [state, formAction] = useActionState(cancelOrderAction, initialActionState);
  useActionToast(state);
  useEffect(() => {
    if (state.success) onSuccess?.();
  }, [state, onSuccess]);

  return (
    <form action={formAction} className="flex flex-wrap items-end gap-2">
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
  onSuccess,
}: {
  orderId: string;
  placedAt: string;
  onSuccess?: () => void;
}) {
  const [state, formAction] = useActionState<ActionState, FormData>(updateOrderDateAction, initialActionState);
  useActionToast(state);
  useEffect(() => {
    if (state.success) onSuccess?.();
  }, [state, onSuccess]);

  return (
    <form action={formAction} className="flex flex-wrap items-end gap-2">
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
