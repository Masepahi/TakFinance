"use server";

import { revalidatePath } from "next/cache";
import { actionError, actionSuccess, type ActionState } from "@/lib/action-state";
import { requireAdminAction, requireStaffOrAdminAction } from "@/lib/auth/action-guards";
import { friendlyError } from "@/lib/errors";
import { tehranTodayKey } from "@/lib/date/range";
import { formText, isUuid, parseNumberInput } from "@/lib/format/parse";
import {
  computeOrderDiscount,
  describeDiscount,
  round2,
  type DiscountMode,
} from "@/lib/orders/discount";
import { getServerClient } from "@/lib/supabase/server";

/** پیام‌های موفقیت عملیات سفارش (با toast نمایش داده می‌شوند — بدون بنر ?status=) */
const SUCCESS_MESSAGES: Record<string, string> = {
  paid: "پرداخت سفارش ثبت شد.",
  cancelled: "سفارش لغو شد و موجودی مواد برگردانده شد.",
  "discount-updated": "تخفیف سفارش به‌روزرسانی شد.",
  updated: "سفارش به‌روزرسانی شد.",
  deleted: "سفارش حذف شد؛ موجودی مواد برگردانده شد.",
};

/** خطای اعتبارسنجی/دیتابیس به شکل ActionState (بدون redirect گزارش وضعیت) */
function fail(message: string): ActionState {
  return actionError(message);
}

export interface OrderSubmission {
  type: "dine_in" | "takeaway";
  tableNo?: string;
  note?: string;
  /** کلید میلادی تاریخ سفارش (yyyy-mm-dd)؛ خالی = اکنون */
  placedDate?: string;
  discountMode: DiscountMode;
  discountValue: number;
  discountReason?: string;
  clientRequestId: string;
  items: Array<{ product_id: string; quantity: number; note?: string; modifiers?: string[] }>;
  payments: Array<{ method_id: string; amount: number }>;
}

/** ثبت سفارش از صندوق سریع (POS) — قیمت‌ها، تخفیف، جمع پرداخت و ثبت‌کننده در سرور اعتبارسنجی/تعیین می‌شوند */
export async function submitOrderAction(payload: OrderSubmission): Promise<ActionState> {
  const user = await requireStaffOrAdminAction();
  if (!payload || !Array.isArray(payload.items) || payload.items.length === 0) {
    return actionError("سبد سفارش خالی است.");
  }
  if (!isUuid(payload.clientRequestId)) {
    return actionError("درخواست نامعتبر است؛ صفحه را دوباره باز کنید.");
  }
  const items = payload.items
    .filter(
      (it) =>
        it &&
        isUuid(it.product_id) &&
        Number.isInteger(it.quantity) &&
        it.quantity > 0 &&
        it.quantity <= 1000,
    )
    .map((it) => ({
      product_id: it.product_id,
      quantity: it.quantity,
      note: typeof it.note === "string" ? it.note.trim() || undefined : undefined,
      modifiers: [
        ...new Set((Array.isArray(it.modifiers) ? it.modifiers : []).filter(isUuid)),
      ].map((id) => ({ option_id: id })),
    }));
  if (items.length === 0) return actionError("سبد سفارش معتبر نیست.");

  const supabase = await getServerClient();

  // ۱) خواندن قیمت واقعی محصولات و افزودنی‌ها از پایگاه داده (عدم اعتماد به مبالغ کلاینت)
  const productIds = [...new Set(items.map((it) => it.product_id))];
  const { data: productRows, error: productsError } = await supabase
    .from("products")
    .select("id, name, price, is_active")
    .in("id", productIds);
  if (productsError) return actionError("بررسی اطلاعات محصولات ناموفق بود؛ دوباره تلاش کنید.");
  const productMap = new Map(
    (productRows ?? []).map((p) => [
      p.id as string,
      p as { id: string; name: string; price: number; is_active: boolean },
    ]),
  );
  for (const it of items) {
    const prod = productMap.get(it.product_id);
    if (!prod) return actionError("یکی از محصولات سبد یافت نشد.");
    if (!prod.is_active && user.role !== "admin") {
      return actionError(`محصول «${prod.name}» غیرفعال است.`);
    }
  }

  const optionIds = [...new Set(items.flatMap((it) => (it.modifiers ?? []).map((m) => m.option_id)))];
  const optionDelta = new Map<string, number>();
  if (optionIds.length > 0) {
    const [optionsRes, groupsRes] = await Promise.all([
      supabase
        .from("customization_options")
        .select("id, group_id, price_delta, is_active")
        .in("id", optionIds),
      supabase.from("customization_groups").select("id, product_id"),
    ]);
    if (optionsRes.error || groupsRes.error) {
      return actionError("بررسی افزودنی‌های سفارش ناموفق بود.");
    }
    const groupProduct = new Map(
      ((groupsRes.data ?? []) as Array<{ id: string; product_id: string }>).map((g) => [
        g.id,
        g.product_id,
      ]),
    );
    const options = (optionsRes.data ?? []) as Array<{
      id: string;
      group_id: string;
      price_delta: number;
      is_active: boolean;
    }>;
    for (const opt of options) {
      if (opt.is_active) optionDelta.set(opt.id, Number(opt.price_delta ?? 0));
    }
    for (const it of items) {
      for (const mod of it.modifiers ?? []) {
        const opt = options.find((o) => o.id === mod.option_id);
        if (!opt || !opt.is_active || groupProduct.get(opt.group_id) !== it.product_id) {
          return actionError("گزینه افزودنی انتخاب‌شده برای این محصول معتبر نیست.");
        }
      }
    }
  }

  // ۲) محاسبه سمت سرور جمع اقلام و تخفیف (اعتبارسنجی نهایی — مبلغ/درصد نامعتبر رد می‌شود)
  let subtotal = 0;
  for (const it of items) {
    const prod = productMap.get(it.product_id)!;
    const delta = (it.modifiers ?? []).reduce((s, m) => s + (optionDelta.get(m.option_id) ?? 0), 0);
    subtotal += (Number(prod.price) + delta) * it.quantity;
  }
  const mode: DiscountMode = payload.discountMode === "percent" ? "percent" : "amount";
  const rawDiscount = payload.discountValue as unknown;
  const discountValue =
    rawDiscount === undefined || rawDiscount === null || rawDiscount === ""
      ? 0
      : Number(rawDiscount);
  const discountResult = computeOrderDiscount({ subtotal, mode, value: discountValue });
  if (discountResult.error) return actionError(discountResult.error);
  const finalTotal = discountResult.total;

  // تاریخ سفارش (شمسی → کلید میلادی در کلاینت)؛ فقط اعتبارسنجی ISO در سرور
  const rawPlaced = typeof payload.placedDate === "string" ? payload.placedDate.trim() : "";
  const placedDate = /^\d{4}-\d{2}-\d{2}$/.test(rawPlaced) ? rawPlaced : null;
  if (rawPlaced && !placedDate) {
    return actionError("تاریخ سفارش معتبر نیست؛ تاریخ را مانند ۱۴۰۵/۱۰/۰۶ (شمسی) وارد کنید.");
  }
  if (placedDate && placedDate > tehranTodayKey()) {
    return actionError("تاریخ سفارش نمی‌تواند برای آینده باشد.");
  }

  // ۳) اعتبارسنجی سخت‌گیرانه ردیف‌های پرداخت (رد مبلغ منفی/صفر/غیرعددی) و تطابق جمع با مبلغ نهایی
  if (payload.payments !== undefined && !Array.isArray(payload.payments)) {
    return actionError("اطلاعات پرداخت نامعتبر است.");
  }
  const payments: Array<{ method_id: string; amount: number }> = [];
  for (const p of payload.payments ?? []) {
    const amount = Number(p?.amount);
    if (!p || !isUuid(p.method_id) || !Number.isFinite(amount) || amount <= 0) {
      return actionError("اطلاعات پرداخت نامعتبر است.");
    }
    payments.push({ method_id: p.method_id, amount: round2(amount) });
  }
  const totalPaid = payments.reduce((s, p) => s + p.amount, 0);
  if (Math.abs(totalPaid - finalTotal) > 0.001) {
    return actionError(
      totalPaid > finalTotal
        ? "جمع پرداخت‌ها بیشتر از مبلغ نهایی سفارش است."
        : "جمع پرداخت‌ها با مبلغ نهایی سفارش برابر نیست.",
    );
  }

  const rpcArgs = {
    p_type: payload.type === "takeaway" ? "takeaway" : "dine_in",
    p_table_no:
      payload.type === "takeaway"
        ? null
        : typeof payload.tableNo === "string"
          ? payload.tableNo.trim() || null
          : null,
    p_note: typeof payload.note === "string" ? payload.note.trim() || null : null,
    p_discount_amount: discountResult.discount,
    p_discount_reason: describeDiscount(
      mode,
      discountValue,
      typeof payload.discountReason === "string" ? payload.discountReason : undefined,
    ),
    p_items: items,
    p_payments: payments,
    // ثبت‌کننده همیشه از کاربر احراز هویت‌شده در پایگاه داده (auth.uid) گرفته می‌شود
    p_created_by: null,
  };
  const isMissingFn = (message: string | null | undefined) =>
    /PGRST202|Could not find the function|does not exist/i.test(message ?? "");
  let result = await supabase.rpc("create_order", {
    ...rpcArgs,
    p_client_token: payload.clientRequestId,
    p_placed_date: placedDate,
  });
  if (result.error && isMissingFn(result.error.message)) {
    // دیتابیس هنوز مهاجرت تاریخ سفارش را اجرا نکرده — بدون پارامتر تاریخ
    result = await supabase.rpc("create_order", {
      ...rpcArgs,
      p_client_token: payload.clientRequestId,
    });
  }
  if (result.error && isMissingFn(result.error.message)) {
    // نسخه خیلی قدیمی: بدون کلید idempotency
    result = await supabase.rpc("create_order", rpcArgs);
  }
  if (result.error) {
    return actionError(
      friendlyError(result.error.message, "ثبت سفارش ناموفق بود؛ موجودی مواد یا اطلاعات پرداخت را بررسی کنید."),
    );
  }
  revalidatePath("/orders");
  revalidatePath("/inventory");
  revalidatePath("/");
  // بدون redirect: پاسخ مستقیم به فرم برمی‌گردد (فرم toast + ریست سبد انجام می‌دهد)
  // تا کل صفحه POS بعد از هر سفارش دوباره از سرور رندر نشود.
  return actionSuccess("سفارش با موفقیت ثبت شد.");
}

export async function addPaymentAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireStaffOrAdminAction();
  const orderId = formText(formData, "orderId", 40);
  const methodId = formText(formData, "methodId", 40);
  const amount = parseNumberInput(formData.get("amount"));
  const tokenRaw = formText(formData, "clientToken", 40);
  if (!isUuid(orderId) || !isUuid(methodId) || !Number.isFinite(amount) || amount <= 0) {
    return fail("پرداخت نامعتبر است.");
  }
  const supabase = await getServerClient();
  const args = { p_order_id: orderId, p_payments: [{ method_id: methodId, amount }] };
  let result = isUuid(tokenRaw)
    ? await supabase.rpc("add_order_payment", { ...args, p_client_token: tokenRaw })
    : await supabase.rpc("add_order_payment", args);
  if (result.error && /PGRST202|Could not find the function/i.test(result.error.message)) {
    result = await supabase.rpc("add_order_payment", args);
  }
  if (result.error) {
    return actionError(friendlyError(result.error.message, "ثبت پرداخت ناموفق بود."));
  }
  revalidatePath("/orders");
  revalidatePath("/");
  return actionSuccess(SUCCESS_MESSAGES.paid);
}

export async function cancelOrderAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireStaffOrAdminAction();
  const orderId = formText(formData, "orderId", 40);
  const reason = formText(formData, "reason", 200);
  if (!isUuid(orderId) || reason.length < 2) return fail("دلیل لغو الزامی است.");
  const supabase = await getServerClient();
  const { error } = await supabase.rpc("cancel_order", { p_order_id: orderId, p_reason: reason });
  if (error) return actionError(friendlyError(error.message, "لغو سفارش ناموفق بود."));
  revalidatePath("/orders");
  revalidatePath("/inventory");
  revalidatePath("/");
  return actionSuccess(SUCCESS_MESSAGES.cancelled);
}

/** ویرایش تاریخ سفارش ثبت‌شده (فقط مدیر) */
export async function updateOrderDateAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdminAction();
  const orderId = formText(formData, "orderId", 40);
  const dateRaw = formText(formData, "placedDate", 10);
  if (!isUuid(orderId)) return fail("سفارش انتخابی معتبر نیست.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateRaw)) {
    return fail("تاریخ سفارش معتبر نیست؛ تاریخ را مانند ۱۴۰۵/۱۰/۰۶ (شمسی) وارد کنید.");
  }
  if (dateRaw > tehranTodayKey()) {
    return fail("تاریخ سفارش نمی‌تواند برای آینده باشد.");
  }
  const supabase = await getServerClient();
  const { error } = await supabase.rpc("update_order_date", {
    p_order_id: orderId,
    p_date: dateRaw,
  });
  if (error) return actionError(friendlyError(error.message, "ویرایش تاریخ سفارش ناموفق بود."));
  revalidateOrderPaths();
  return actionSuccess(SUCCESS_MESSAGES.updated);
}

/** حذف یک قلم از سفارش ثبت‌شده (فقط مدیر) — با برگرداندن موجودی همان قلم */
export async function removeOrderItemAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdminAction();
  const orderId = formText(formData, "orderId", 40);
  const itemId = formText(formData, "itemId", 40);
  const reason = formText(formData, "reason", 200);
  if (!isUuid(orderId) || !isUuid(itemId)) return fail("سفارش یا قلم انتخابی معتبر نیست.");
  if (reason.length < 2) return fail("دلیل حذف قلم الزامی است.");
  const supabase = await getServerClient();
  const { error } = await supabase.rpc("remove_order_item", {
    p_order_id: orderId,
    p_item_id: itemId,
    p_reason: reason,
  });
  if (error) return actionError(friendlyError(error.message, "حذف قلم سفارش ناموفق بود."));
  revalidateOrderPaths();
  return actionSuccess(SUCCESS_MESSAGES.updated);
}

/** حذف کامل سفارش (فقط مدیر) — با برگرداندن موجودی و ثبت Audit کامل */
export async function deleteOrderAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdminAction();
  const orderId = formText(formData, "orderId", 40);
  const reason = formText(formData, "reason", 200);
  if (!isUuid(orderId)) return fail("سفارش انتخابی معتبر نیست.");
  if (reason.length < 2) return fail("دلیل حذف سفارش الزامی است.");
  const supabase = await getServerClient();
  const { error } = await supabase.rpc("delete_order", {
    p_order_id: orderId,
    p_reason: reason,
  });
  if (error) return actionError(friendlyError(error.message, "حذف سفارش ناموفق بود."));
  revalidateOrderPaths();
  return actionSuccess(SUCCESS_MESSAGES.deleted);
}

function revalidateOrderPaths() {
  revalidatePath("/orders");
  revalidatePath("/");
  revalidatePath("/inventory");
  revalidatePath("/analytics");
  revalidatePath("/finance");
  revalidatePath("/break-even");
}

export async function updateDiscountAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdminAction();
  const orderId = formText(formData, "orderId", 40);
  const discount = parseNumberInput(formData.get("discountAmount"));
  if (!isUuid(orderId) || !Number.isFinite(discount) || discount < 0) {
    return fail("مبلغ تخفیف نامعتبر است.");
  }
  const supabase = await getServerClient();
  const { error } = await supabase.rpc("update_order_discount", {
    p_order_id: orderId,
    p_discount_amount: discount,
    p_discount_reason: formText(formData, "discountReason", 200) || null,
  });
  if (error) return actionError(friendlyError(error.message, "ویرایش تخفیف ناموفق بود."));
  revalidatePath("/orders");
  return actionSuccess(SUCCESS_MESSAGES["discount-updated"]);
}

/** افزودن قلم به سفارش ثبت‌شده (فقط مدیر) — با کسر موجودی و به‌روزرسانی جمع */
export async function addOrderItemAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdminAction();
  const orderId = formText(formData, "orderId", 40);
  const productId = formText(formData, "productId", 40);
  const quantity = parseNumberInput(formData.get("quantity"));
  if (!isUuid(orderId) || !isUuid(productId)) return fail("سفارش یا محصول انتخابی معتبر نیست.");
  if (!Number.isInteger(quantity) || quantity <= 0 || quantity > 1000) {
    return fail("تعداد قلم باید عددی بین ۱ تا ۱۰۰۰ باشد.");
  }
  const supabase = await getServerClient();
  const { error } = await supabase.rpc("add_order_item", {
    p_order_id: orderId,
    p_product_id: productId,
    p_quantity: quantity,
    p_reason: formText(formData, "reason", 200) || "افزودن قلم به سفارش",
  });
  if (error) return actionError(friendlyError(error.message, "افزودن قلم به سفارش ناموفق بود."));
  revalidateOrderPaths();
  return actionSuccess("قلم به سفارش اضافه شد.");
}

/** ویرایش روش/مبلغ یک پرداخت ثبت‌شده (فقط مدیر) — با بازمحاسبه وضعیت سفارش */
export async function updateOrderPaymentAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdminAction();
  const orderId = formText(formData, "orderId", 40);
  const paymentId = formText(formData, "paymentId", 40);
  const methodId = formText(formData, "methodId", 40);
  const amount = parseNumberInput(formData.get("amount"));
  if (!isUuid(orderId) || !isUuid(paymentId) || !isUuid(methodId)) {
    return fail("سفارش، پرداخت یا روش پرداخت معتبر نیست.");
  }
  if (!Number.isFinite(amount) || amount <= 0) return fail("مبلغ پرداخت نامعتبر است.");
  const supabase = await getServerClient();
  const { error } = await supabase.rpc("update_order_payment", {
    p_order_id: orderId,
    p_payment_id: paymentId,
    p_method_id: methodId,
    p_amount: amount,
    p_reason: formText(formData, "reason", 200) || "ویرایش پرداخت",
  });
  if (error) return actionError(friendlyError(error.message, "ویرایش پرداخت ناموفق بود."));
  revalidatePath("/orders");
  revalidatePath("/");
  return actionSuccess("پرداخت به‌روزرسانی شد.");
}
