"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { friendlyError } from "@/lib/errors";
import { formText, isUuid, parseNumberInput } from "@/lib/format/parse";
import {
  computeOrderDiscount,
  describeDiscount,
  round2,
  type DiscountMode,
} from "@/lib/orders/discount";
import { getServerClient } from "@/lib/supabase/server";

function fail(message: string): never {
  redirect("/orders?error=" + encodeURIComponent(message.slice(0, 200)));
}

export interface OrderSubmission {
  type: "dine_in" | "takeaway";
  tableNo?: string;
  note?: string;
  discountMode: DiscountMode;
  discountValue: number;
  discountReason?: string;
  clientRequestId: string;
  items: Array<{ product_id: string; quantity: number; note?: string; modifiers?: string[] }>;
  payments: Array<{ method_id: string; amount: number }>;
}

/** ثبت سفارش از صندوق سریع (POS) — قیمت‌ها، تخفیف، جمع پرداخت و ثبت‌کننده در سرور اعتبارسنجی/تعیین می‌شوند */
export async function submitOrderAction(payload: OrderSubmission): Promise<{ error: string } | void> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!payload || !Array.isArray(payload.items) || payload.items.length === 0) {
    return { error: "سبد سفارش خالی است." };
  }
  if (!isUuid(payload.clientRequestId)) {
    return { error: "درخواست نامعتبر است؛ صفحه را دوباره باز کنید." };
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
  if (items.length === 0) return { error: "سبد سفارش معتبر نیست." };

  const supabase = await getServerClient();

  // ۱) خواندن قیمت واقعی محصولات و افزودنی‌ها از پایگاه داده (عدم اعتماد به مبالغ کلاینت)
  const productIds = [...new Set(items.map((it) => it.product_id))];
  const { data: productRows, error: productsError } = await supabase
    .from("products")
    .select("id, name, price, is_active")
    .in("id", productIds);
  if (productsError) return { error: "بررسی اطلاعات محصولات ناموفق بود؛ دوباره تلاش کنید." };
  const productMap = new Map(
    (productRows ?? []).map((p) => [
      p.id as string,
      p as { id: string; name: string; price: number; is_active: boolean },
    ]),
  );
  for (const it of items) {
    const prod = productMap.get(it.product_id);
    if (!prod) return { error: "یکی از محصولات سبد یافت نشد." };
    if (!prod.is_active && user.role !== "admin") {
      return { error: `محصول «${prod.name}» غیرفعال است.` };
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
      return { error: "بررسی افزودنی‌های سفارش ناموفق بود." };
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
          return { error: "گزینه افزودنی انتخاب‌شده برای این محصول معتبر نیست." };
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
  if (discountResult.error) return { error: discountResult.error };
  const finalTotal = discountResult.total;

  // ۳) اعتبارسنجی سخت‌گیرانه ردیف‌های پرداخت (رد مبلغ منفی/صفر/غیرعددی) و تطابق جمع با مبلغ نهایی
  if (payload.payments !== undefined && !Array.isArray(payload.payments)) {
    return { error: "اطلاعات پرداخت نامعتبر است." };
  }
  const payments: Array<{ method_id: string; amount: number }> = [];
  for (const p of payload.payments ?? []) {
    const amount = Number(p?.amount);
    if (!p || !isUuid(p.method_id) || !Number.isFinite(amount) || amount <= 0) {
      return { error: "اطلاعات پرداخت نامعتبر است." };
    }
    payments.push({ method_id: p.method_id, amount: round2(amount) });
  }
  const totalPaid = payments.reduce((s, p) => s + p.amount, 0);
  if (Math.abs(totalPaid - finalTotal) > 0.001) {
    return { error: totalPaid > finalTotal ? "جمع پرداخت‌ها بیشتر از مبلغ نهایی سفارش است." : "جمع پرداخت‌ها با مبلغ نهایی سفارش برابر نیست." };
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
  let result = await supabase.rpc("create_order", { ...rpcArgs, p_client_token: payload.clientRequestId });
  if (result.error && /PGRST202|Could not find the function/i.test(result.error.message)) {
    result = await supabase.rpc("create_order", rpcArgs);
  }
  if (result.error) {
    return { error: friendlyError(result.error.message, "ثبت سفارش ناموفق بود؛ موجودی مواد یا اطلاعات پرداخت را بررسی کنید.") };
  }
  revalidatePath("/orders");
  revalidatePath("/inventory");
  revalidatePath("/");
  redirect("/orders?status=created");
}

export async function addPaymentAction(formData: FormData): Promise<void> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const orderId = formText(formData, "orderId", 40);
  const methodId = formText(formData, "methodId", 40);
  const amount = parseNumberInput(formData.get("amount"));
  const tokenRaw = formText(formData, "clientToken", 40);
  if (!isUuid(orderId) || !isUuid(methodId) || !Number.isFinite(amount) || amount <= 0) fail("پرداخت نامعتبر است.");
  const supabase = await getServerClient();
  const args = { p_order_id: orderId, p_payments: [{ method_id: methodId, amount }] };
  let result = isUuid(tokenRaw)
    ? await supabase.rpc("add_order_payment", { ...args, p_client_token: tokenRaw })
    : await supabase.rpc("add_order_payment", args);
  if (result.error && /PGRST202|Could not find the function/i.test(result.error.message)) {
    result = await supabase.rpc("add_order_payment", args);
  }
  if (result.error) fail(friendlyError(result.error.message, "ثبت پرداخت ناموفق بود."));
  revalidatePath("/orders");
  revalidatePath("/");
  redirect("/orders?status=paid");
}

export async function cancelOrderAction(formData: FormData): Promise<void> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const orderId = formText(formData, "orderId", 40);
  const reason = formText(formData, "reason", 200);
  if (!isUuid(orderId) || reason.length < 2) fail("دلیل لغو الزامی است.");
  const supabase = await getServerClient();
  const { error } = await supabase.rpc("cancel_order", { p_order_id: orderId, p_reason: reason });
  if (error) fail(friendlyError(error.message, "لغو سفارش ناموفق بود."));
  revalidatePath("/orders");
  revalidatePath("/inventory");
  revalidatePath("/");
  redirect("/orders?status=cancelled");
}

export async function updateDiscountAction(formData: FormData): Promise<void> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "admin") redirect("/orders");
  const orderId = formText(formData, "orderId", 40);
  const discount = parseNumberInput(formData.get("discountAmount"));
  if (!isUuid(orderId) || !Number.isFinite(discount) || discount < 0) fail("مبلغ تخفیف نامعتبر است.");
  const supabase = await getServerClient();
  const { error } = await supabase.rpc("update_order_discount", {
    p_order_id: orderId,
    p_discount_amount: discount,
    p_discount_reason: formText(formData, "discountReason", 200) || null,
  });
  if (error) fail(friendlyError(error.message, "ویرایش تخفیف ناموفق بود."));
  revalidatePath("/orders");
  redirect("/orders?status=discount-updated");
}
