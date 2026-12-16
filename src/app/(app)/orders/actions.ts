"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { formText, isUuid, parseNumberInput } from "@/lib/format/parse";
import { getServerClient } from "@/lib/supabase/server";

function fail(message: string): never {
  redirect("/orders?error=" + encodeURIComponent(message.slice(0, 200)));
}

export async function createOrderAction(formData: FormData): Promise<void> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  let items: unknown;
  let payments: unknown;
  try {
    items = JSON.parse(formText(formData, "items", 30000));
    payments = JSON.parse(formText(formData, "payments", 10000));
  } catch {
    fail("ساختار سفارش نامعتبر است.");
  }
  if (!Array.isArray(items) || items.length === 0) fail("حداقل یک قلم سفارش لازم است.");
  const type = formText(formData, "type", 20) === "takeaway" ? "takeaway" : "dine_in";
  const createdBy = formText(formData, "createdBy", 40);
  const supabase = await getServerClient();
  const { data, error } = await supabase.rpc("create_order", {
    p_type: type,
    p_table_no: formText(formData, "tableNo", 20) || null,
    p_note: formText(formData, "note", 300) || null,
    p_discount_amount: parseNumberInput(formData.get("discountAmount")) || 0,
    p_discount_reason: formText(formData, "discountReason", 200) || null,
    p_items: items,
    p_payments: Array.isArray(payments) ? payments : [],
    p_created_by: isUuid(createdBy) ? createdBy : null,
  });
  if (error) fail(error.message);
  revalidatePath("/orders");
  revalidatePath("/inventory");
  revalidatePath("/");
  redirect(`/orders?status=created&no=${encodeURIComponent(String(data ?? ""))}`);
}

export async function addPaymentAction(formData: FormData): Promise<void> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const orderId = formText(formData, "orderId", 40);
  const methodId = formText(formData, "methodId", 40);
  const amount = parseNumberInput(formData.get("amount"));
  if (!isUuid(orderId) || !isUuid(methodId) || !Number.isFinite(amount) || amount <= 0) fail("پرداخت نامعتبر است.");
  const supabase = await getServerClient();
  const { error } = await supabase.rpc("add_order_payment", {
    p_order_id: orderId,
    p_payments: [{ method_id: methodId, amount }],
  });
  if (error) fail(error.message);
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
  if (error) fail(error.message);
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
  if (error) fail(error.message);
  revalidatePath("/orders");
  redirect("/orders?status=discount-updated");
}
