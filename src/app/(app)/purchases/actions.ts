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


/**
 * افزودن سریع قلم جدید هنگام خرید (مدیر و کارمند).
 * نام تکراری در سطح پایگاه داده رد می‌شود (RPC مشترک با صفحه مواد اولیه).
 * مقدار/قیمت اولیه وارد سبد خرید می‌شود؛ خودِ موجودی با ثبت همان فاکتور خرید
 * افزایش می‌یابد (بدون دوباره‌کاری).
 */
export async function quickCreateIngredientAction(payload: {
  name: string;
  category?: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  threshold: number;
}): Promise<
  | { ok: true; ingredient: { id: string; name: string; unit: "g" | "ml" | "unit"; category: string; averageCost: number } }
  | { ok: false; error: string }
> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "نشست شما منقضی شده است؛ دوباره وارد شوید." };
  const name = String(payload?.name ?? "").trim().slice(0, 80);
  const unit = String(payload?.unit ?? "");
  const category = String(payload?.category ?? "").trim().slice(0, 40);
  const quantity = Number(payload?.quantity);
  const unitPrice = Number(payload?.unitPrice);
  const threshold = Number(payload?.threshold);
  if (name.length < 2) return { ok: false, error: "نام قلم را وارد کنید (حداقل ۲ حرف)." };
  if (!["g", "ml", "unit"].includes(unit)) return { ok: false, error: "واحد پایه را انتخاب کنید." };
  if (!Number.isFinite(quantity) || quantity <= 0) return { ok: false, error: "مقدار اولیه باید بزرگ‌تر از صفر باشد." };
  if (!Number.isFinite(unitPrice) || unitPrice < 0) return { ok: false, error: "قیمت خرید نامعتبر است." };
  if (!Number.isFinite(threshold) || threshold < 0) return { ok: false, error: "حد هشدار نامعتبر است." };

  const supabase = await getServerClient();
  const { data, error } = await supabase.rpc("quick_create_ingredient", {
    p_name: name,
    p_category: category || null,
    p_unit: unit,
    p_low_stock_threshold: threshold,
  });
  if (error || !data) {
    const message = /تکراری/i.test(error?.message ?? "")
      ? "ماده اولیه‌ای با همین نام قبلاً ثبت شده است."
      : "ثبت قلم جدید ناموفق بود؛ دوباره تلاش کنید.";
    return { ok: false, error: message };
  }
  revalidatePath("/purchases");
  revalidatePath("/ingredients");
  revalidatePath("/inventory");
  return {
    ok: true,
    ingredient: {
      id: String(data),
      name,
      unit: unit as "g" | "ml" | "unit",
      category: category || "عمومی",
      averageCost: 0,
    },
  };
}

/** ویرایش مشخصات فاکتور خرید (فقط مدیر) — اقلام و موجودی دست‌نمی‌خورد */
export async function updatePurchaseDetailsAction(formData: FormData): Promise<void> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "admin") redirect("/orders");
  const purchaseId = formText(formData, "purchaseId", 40);
  if (!isUuid(purchaseId)) redirect("/purchases?error=" + encodeURIComponent("خرید انتخابی معتبر نیست."));

  const dateRaw = formText(formData, "purchaseDate", 10);
  const invoiceNo = formText(formData, "invoiceNo", 60);
  const note = formText(formData, "note", 300);
  const paidAmount = parseNumberInput(formData.get("paidAmount"));
  const methodRaw = formText(formData, "paymentMethodId", 40);
  if (!Number.isFinite(paidAmount) || paidAmount < 0) {
    redirect("/purchases?error=" + encodeURIComponent("مبلغ پرداختی نامعتبر است."));
  }
  const purchaseDate = /^\d{4}-\d{2}-\d{2}$/.test(dateRaw) ? dateRaw : null;

  const supabase = await getServerClient();
  const { error } = await supabase.rpc("update_purchase_details", {
    p_purchase_id: purchaseId,
    p_purchase_date: purchaseDate,
    p_invoice_no: invoiceNo,
    p_note: note,
    p_paid_amount: paidAmount,
    p_payment_method_id: isUuid(methodRaw) ? methodRaw : null,
  });
  if (error) {
    redirect("/purchases?error=" + encodeURIComponent(friendlyError(error.message, "ویرایش خرید ناموفق بود.")));
  }
  revalidatePath("/purchases");
  revalidatePath("/finance");
  revalidatePath("/expenses");
  revalidatePath("/");
  redirect("/purchases?status=updated");
}

/**
 * حذف کامل خرید (فقط مدیر) — با برگرداندن خودکار باقیمانده موجودی،
 * اصلاح میانگین موزون و ثبت کامل در Audit. اگر موجودی کافی نباشد متوقف می‌شود.
 */
export async function deletePurchaseAction(formData: FormData): Promise<void> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "admin") redirect("/orders");
  const purchaseId = formText(formData, "purchaseId", 40);
  const reason = formText(formData, "reason", 200);
  if (!isUuid(purchaseId)) redirect("/purchases?error=" + encodeURIComponent("خرید انتخابی معتبر نیست."));
  if (reason.length < 2) redirect("/purchases?error=" + encodeURIComponent("دلیل حذف خرید الزامی است."));

  const supabase = await getServerClient();
  const { error } = await supabase.rpc("delete_purchase", {
    p_purchase_id: purchaseId,
    p_reason: reason,
  });
  if (error) {
    redirect("/purchases?error=" + encodeURIComponent(friendlyError(error.message, "حذف خرید ناموفق بود؛ موجودی فعلی را بررسی کنید.")));
  }
  revalidatePath("/purchases");
  revalidatePath("/inventory");
  revalidatePath("/finance");
  revalidatePath("/expenses");
  revalidatePath("/recipes");
  revalidatePath("/products");
  revalidatePath("/");
  redirect("/purchases?status=deleted");
}

/**
 * اصلاح یک برگشت ثبت‌شده (مدیر):
 * - مقدار جدید بیشتر از قبل → برگشت اضافه (return_purchase_item)
 * - مقدار جدید کمتر از قبل → انصراف بخشی از برگشت (reverse_purchase_return)
 * موجودی، میانگین موزون و مبلغ فاکتور همگی در پایگاه داده اصلاح می‌شوند.
 */
export async function updatePurchaseReturnAction(formData: FormData): Promise<void> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "admin") redirect("/orders");
  const itemId = formText(formData, "itemId", 40);
  const newQty = parseNumberInput(formData.get("quantity"));
  const reason = formText(formData, "reason", 200);
  if (!isUuid(itemId)) redirect("/purchases?error=" + encodeURIComponent("قلم خرید معتبر نیست."));
  if (!Number.isFinite(newQty) || newQty < 0) redirect("/purchases?error=" + encodeURIComponent("مقدار برگشت جدید نامعتبر است."));
  if (reason.length < 2) redirect("/purchases?error=" + encodeURIComponent("دلیل اصلاح برگشت الزامی است."));

  const supabase = await getServerClient();
  const { data: item } = await supabase
    .from("purchase_items")
    .select("id, quantity, returned_quantity")
    .eq("id", itemId)
    .maybeSingle();
  if (!item) redirect("/purchases?error=" + encodeURIComponent("قلم خرید پیدا نشد."));
  const current = Math.round(Number(item.returned_quantity ?? 0) * 1000) / 1000;
  const limit = Number(item.quantity);
  if (newQty > limit + 0.0001) {
    redirect("/purchases?error=" + encodeURIComponent("مقدار برگشت جدید نمی‌تواند بیشتر از مقدار خرید باشد."));
  }
  const delta = Math.round((newQty - current) * 1000) / 1000;
  if (delta > 0) {
    const { error } = await supabase.rpc("return_purchase_item", {
      p_purchase_item_id: itemId,
      p_quantity: delta,
      p_reason: reason,
    });
    if (error) redirect("/purchases?error=" + encodeURIComponent(friendlyError(error.message, "افزایش برگشت ناموفق بود؛ موجودی را بررسی کنید.")));
  } else if (delta < 0) {
    const { error } = await supabase.rpc("reverse_purchase_return", {
      p_purchase_item_id: itemId,
      p_quantity: -delta,
      p_reason: reason,
    });
    if (error) redirect("/purchases?error=" + encodeURIComponent(friendlyError(error.message, "کاهش برگشت ناموفق بود.")));
  }
  revalidatePath("/purchases");
  revalidatePath("/inventory");
  revalidatePath("/finance");
  revalidatePath("/expenses");
  revalidatePath("/recipes");
  revalidatePath("/products");
  revalidatePath("/");
  redirect("/purchases?status=return-updated");
}

/** لغو کامل برگشت یک قلم (مدیر) — موجودی و مبلغ فاکتور برمی‌گردد */
export async function deletePurchaseReturnAction(formData: FormData): Promise<void> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "admin") redirect("/orders");
  const itemId = formText(formData, "itemId", 40);
  const reason = formText(formData, "reason", 200) || "انصراف کامل برگشت توسط مدیر";
  if (!isUuid(itemId)) redirect("/purchases?error=" + encodeURIComponent("قلم خرید معتبر نیست."));

  const supabase = await getServerClient();
  const { data: item } = await supabase
    .from("purchase_items")
    .select("id, returned_quantity")
    .eq("id", itemId)
    .maybeSingle();
  if (!item) redirect("/purchases?error=" + encodeURIComponent("قلم خرید پیدا نشد."));
  const returned = Math.round(Number(item.returned_quantity ?? 0) * 1000) / 1000;
  if (returned <= 0) redirect("/purchases?error=" + encodeURIComponent("برگشتی برای این قلم ثبت نشده است."));

  const { error } = await supabase.rpc("reverse_purchase_return", {
    p_purchase_item_id: itemId,
    p_quantity: returned,
    p_reason: reason,
  });
  if (error) redirect("/purchases?error=" + encodeURIComponent(friendlyError(error.message, "لغو برگشت ناموفق بود.")));
  revalidatePath("/purchases");
  revalidatePath("/inventory");
  revalidatePath("/finance");
  revalidatePath("/expenses");
  revalidatePath("/recipes");
  revalidatePath("/products");
  revalidatePath("/");
  redirect("/purchases?status=return-deleted");
}

/**
 * ویرایش سریع مشخصات یک ماده اولیه از داخل سبد خرید (مدیر و کارمند).
 * نام/دسته/واحد پایه در پایگاه داده اعتبارسنجی می‌شود؛ تغییر واحد پایه
 * فقط وقتی مجاز است که ماده هنوز موجودی یا دستور پخت نداشته باشد.
 */
export async function quickUpdateIngredientAction(payload: {
  id: string;
  name: string;
  category?: string;
  unit: string;
}): Promise<
  | { ok: true; ingredient: { id: string; name: string; unit: "g" | "ml" | "unit"; category: string } }
  | { ok: false; error: string }
> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "نشست شما منقضی شده است؛ دوباره وارد شوید." };
  const id = String(payload?.id ?? "");
  const name = String(payload?.name ?? "").trim().slice(0, 80);
  const unit = String(payload?.unit ?? "");
  const category = String(payload?.category ?? "").trim().slice(0, 40);
  if (!isUuid(id)) return { ok: false, error: "ماده اولیه انتخابی معتبر نیست." };
  if (name.length < 2) return { ok: false, error: "نام قلم را وارد کنید (حداقل ۲ حرف)." };
  if (!["g", "ml", "unit"].includes(unit)) return { ok: false, error: "واحد پایه را انتخاب کنید." };

  const supabase = await getServerClient();
  const { error } = await supabase.rpc("quick_update_ingredient", {
    p_id: id,
    p_name: name,
    p_category: category || null,
    p_unit: unit,
  });
  if (error) {
    const message = error.message || "";
    if (/تکراری/i.test(message)) return { ok: false, error: "ماده اولیه‌ای با همین نام قبلاً ثبت شده است." };
    if (/واحد پایه فقط/i.test(message) || /دستور پخت/i.test(message)) return { ok: false, error: message };
    if (/یافت نشد/i.test(message)) return { ok: false, error: "ماده اولیه پیدا نشد؛ صفحه را تازه کنید." };
    return { ok: false, error: friendlyError(message, "ویرایش ماده اولیه ناموفق بود.") };
  }
  revalidatePath("/purchases");
  revalidatePath("/ingredients");
  revalidatePath("/inventory");
  revalidatePath("/recipes");
  return { ok: true, ingredient: { id, name, unit: unit as "g" | "ml" | "unit", category: category || "عمومی" } };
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
