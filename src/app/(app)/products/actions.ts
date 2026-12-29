"use server";

import { revalidatePath } from "next/cache";
import { actionError, actionSuccess, type ActionState } from "@/lib/action-state";
import { requireAdminAction } from "@/lib/auth/action-guards";
import { friendlyError } from "@/lib/errors";
import { formText, isUuid, parseNumberInput } from "@/lib/format/parse";
import { getAdminClient } from "@/lib/supabase/admin";

function refresh() {
  revalidatePath("/products");
  revalidatePath("/recipes");
  revalidatePath("/");
}

function productPayload(formData: FormData) {
  const name = formText(formData, "name", 100);
  const price = parseNumberInput(formData.get("price"));
  const categoryRaw = formText(formData, "categoryId", 40);
  return {
    name,
    price,
    description: formText(formData, "description", 300) || null,
    size_label: formText(formData, "sizeLabel", 40) || null,
    is_seasonal: formData.get("isSeasonal") === "on",
    is_active: formData.get("isActive") === "on",
    category_id: isUuid(categoryRaw) ? categoryRaw : null,
  };
}

export async function createProductAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requireAdminAction();
  const payload = productPayload(formData);
  if (payload.name.length < 2) return actionError("نام واردشده کوتاه یا نامعتبر است.");
  if (!Number.isFinite(payload.price) || payload.price < 0) {
    return actionError("قیمت باید عددی و نامنفی باشد.");
  }
  const db = getAdminClient();
  const { error } = await db.from("products").insert(payload);
  if (error) return actionError(friendlyError(error.message, "ذخیره تغییرات ناموفق بود."));
  refresh();
  return actionSuccess("محصول جدید ساخته شد.");
}

export async function updateProductAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requireAdminAction();
  const id = formText(formData, "id", 40);
  if (!isUuid(id)) return actionError("ورودی نامعتبر است.");
  const payload = productPayload(formData);
  if (payload.name.length < 2) return actionError("نام واردشده کوتاه یا نامعتبر است.");
  if (!Number.isFinite(payload.price) || payload.price < 0) {
    return actionError("قیمت باید عددی و نامنفی باشد.");
  }
  const db = getAdminClient();
  const { error } = await db.from("products").update(payload).eq("id", id);
  if (error) return actionError(friendlyError(error.message, "ذخیره تغییرات ناموفق بود."));
  refresh();
  return actionSuccess("محصول به‌روزرسانی شد.");
}

export async function recalcCostsAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requireAdminAction();
  const db = getAdminClient();
  const { error } = await db.rpc("recalc_product_costs");
  if (error) return actionError(friendlyError(error.message, "ذخیره تغییرات ناموفق بود."));
  refresh();
  return actionSuccess("بهای تمام‌شده همه محصولات بازمحاسبه شد.");
}
