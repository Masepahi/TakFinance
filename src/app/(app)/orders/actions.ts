"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { friendlyError } from "@/lib/errors";
import { formText, isUuid, parseNumberInput } from "@/lib/format/parse";
import { getServerClient } from "@/lib/supabase/server";

function fail(message: string): never {
  redirect("/orders?error=" + encodeURIComponent(message.slice(0, 200)));
}

export interface OrderSubmission {
  type: "dine_in" | "takeaway";
  tableNo?: string;
  note?: string;
  discountAmount?: number;
  discountReason?: string;
  createdBy?: string;
  clientRequestId: string;
  items: Array<{ product_id: string; quantity: number; note?: string; modifiers?: string[] }>;
  payments: Array<{ method_id: string; amount: number }>;
}

/** ثبت سفارش از صندوق سریع (POS) با کلید جلوگیری از ثبت تکراری */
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
    .filter((it) => isUuid(it.product_id) && Number.isInteger(it.quantity) && it.quantity > 0)
    .map((it) => ({
      product_id: it.product_id,
      quantity: it.quantity,
      note: it.note?.trim() || undefined,
      modifiers: (it.modifiers ?? []).filter(isUuid).map((id) => ({ option_id: id })),
    }));
  if (items.length === 0) return { error: "سبد سفارش معتبر نیست." };

  const payments = (payload.payments ?? [])
    .filter((p) => isUuid(p.method_id) && Number(p.amount) > 0)
    .map((p) => ({ method_id: p.method_id, amount: p.amount }));
  const totalPaid = payments.reduce((s, p) => s + p.amount, 0);
  const total = items.reduce((s, it) => {
    const prod = payload.items.find((p) => p.product_id === it.product_id);
    void prod;
    return s;
  }, 0);
  void total;
  void totalPaid;

  const supabase = await getServerClient();
  const rpcArgs = {
    p_type: payload.type === "takeaway" ? "takeaway" : "dine_in",
    p_table_no: payload.type === "takeaway" ? null : payload.tableNo?.trim() || null,
    p_note: payload.note?.trim() || null,
    p_discount_amount: Math.max(Number(payload.discountAmount) || 0, 0),
    p_discount_reason: payload.discountReason?.trim() || null,
    p_items: items,
    p_payments: payments,
    p_created_by: user.role === "admin" && isUuid(payload.createdBy) ? payload.createdBy : null,
  };
  let result = await supabase.rpc("create_order", { ...rpcArgs, p_client_token: payload.clientRequestId });
  // سازگاری با نسخه پیش از به‌روزرسانی پایگاه داده (پارامتر token هنوز وجود ندارد)
  if (result.error && /PGRST202|Could not find the function/i.test(result.error.message)) {
    result = await supabase.rpc("create_order", rpcArgs);
  }
  if (result.error) {
    return { error: friendlyError(result.error.message, "ثبت سفارش ناموفق بود؛ موجودی مواد یا اطلاعات پرداخت را بررسی کنید.") };
  }
  revalidatePath("/orders");
  revalidatePath("/inventory");
  revalidatePath("/");
  redirect(`/orders?status=created&no=${encodeURIComponent(String(result.data ?? ""))}`);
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
