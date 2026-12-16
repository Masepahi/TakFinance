"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { friendlyError } from "@/lib/errors";
import { formText, isUuid, parseNumberInput } from "@/lib/format/parse";
import { getAdminClient } from "@/lib/supabase/admin";
import { getServerClient } from "@/lib/supabase/server";

export async function createPurchaseAction(formData: FormData): Promise<void> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const rawItems = formText(formData, "items", 20000);
  let items: unknown;
  try { items = JSON.parse(rawItems); } catch { items = null; }
  if (!Array.isArray(items) || items.length === 0) redirect("/purchases?error=" + encodeURIComponent("حداقل یک قلم خرید لازم است."));

  const supplierRaw = formText(formData, "supplierId", 40);
  const methodRaw = formText(formData, "paymentMethodId", 40);
  const dateRaw = formText(formData, "purchaseDate", 10);
  const supabase = await getServerClient();
  const { error } = await supabase.rpc("create_purchase", {
    p_supplier_id: isUuid(supplierRaw) ? supplierRaw : null,
    p_purchase_date: /^\d{4}-\d{2}-\d{2}$/.test(dateRaw) ? dateRaw : null,
    p_invoice_no: formText(formData, "invoiceNo", 60) || null,
    p_note: formText(formData, "note", 300) || null,
    p_items: items,
    p_shipping_amount: parseNumberInput(formData.get("shippingAmount")) || 0,
    p_discount_amount: parseNumberInput(formData.get("discountAmount")) || 0,
    p_payment_method_id: isUuid(methodRaw) ? methodRaw : null,
    p_paid_amount: parseNumberInput(formData.get("paidAmount")) || 0,
    p_payment_note: formText(formData, "paymentNote", 200) || null,
  });
  if (error) {
    redirect("/purchases?error=" + encodeURIComponent(friendlyError(error.message, "ثبت فاکتور خرید ناموفق بود؛ اطلاعات و موجودی را بررسی کنید.")));
  }
  revalidatePath("/purchases");
  revalidatePath("/inventory");
  revalidatePath("/recipes");
  revalidatePath("/products");
  revalidatePath("/");
  redirect("/purchases?status=created");
}

export async function createSupplierAction(formData: FormData): Promise<void> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "admin") redirect("/orders");
  const name = formText(formData, "name", 80);
  if (name.length < 2) redirect("/purchases?error=" + encodeURIComponent("نام تأمین‌کننده کوتاه است."));
  const db = getAdminClient();
  const { error } = await db.from("suppliers").insert({
    name,
    contact_name: formText(formData, "contactName", 60) || null,
    phone: formText(formData, "phone", 30) || null,
    address: formText(formData, "address", 200) || null,
  });
  if (error) redirect("/purchases?error=" + encodeURIComponent(friendlyError(error.message, "ثبت تأمین‌کننده ناموفق بود.")));
  revalidatePath("/purchases");
  revalidatePath("/inventory");
  redirect("/purchases?status=supplier-created");
}

export async function toggleSupplierAction(formData: FormData): Promise<void> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "admin") redirect("/orders");
  const id = formText(formData, "id", 40);
  if (!isUuid(id)) redirect("/purchases?error=" + encodeURIComponent("شناسه نامعتبر است."));
  const db = getAdminClient();
  const { data: sup } = await db.from("suppliers").select("is_active").eq("id", id).maybeSingle();
  if (!sup) redirect("/purchases?error=" + encodeURIComponent("تأمین‌کننده یافت نشد."));
  await db.from("suppliers").update({ is_active: !sup.is_active }).eq("id", id);
  revalidatePath("/purchases");
  redirect("/purchases?status=supplier-updated");
}


/** برگشت از خرید و اصلاح فاکتور (فقط مدیر) — اتمیک در پایگاه داده */
export async function returnPurchaseItemAction(formData: FormData): Promise<void> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "admin") redirect("/orders");
  const itemId = formText(formData, "itemId", 40);
  const quantity = parseNumberInput(formData.get("quantity"));
  const reason = formText(formData, "reason", 200);
  if (!isUuid(itemId) || !Number.isFinite(quantity) || quantity <= 0 || reason.length < 2) {
    redirect("/purchases?error=" + encodeURIComponent("مقدار و دلیل برگشت از خرید را کامل وارد کنید."));
  }
  const supabase = await getServerClient();
  const { error } = await supabase.rpc("return_purchase_item", {
    p_purchase_item_id: itemId,
    p_quantity: quantity,
    p_reason: reason,
  });
  if (error) {
    redirect("/purchases?error=" + encodeURIComponent(friendlyError(error.message, "برگشت از خرید ناموفق بود؛ موجودی فعلی را بررسی کنید.")));
  }
  revalidatePath("/purchases");
  revalidatePath("/inventory");
  revalidatePath("/recipes");
  revalidatePath("/products");
  revalidatePath("/");
  redirect("/purchases?status=returned");
}
