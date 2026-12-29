"use server";

import { revalidatePath } from "next/cache";
import { actionError, actionSuccess, type ActionState } from "@/lib/action-state";
import { requireAdminAction } from "@/lib/auth/action-guards";
import { friendlyError } from "@/lib/errors";
import { formText, isUuid, parseNumberInput } from "@/lib/format/parse";
import { getAdminClient } from "@/lib/supabase/admin";
import { getServerClient } from "@/lib/supabase/server";

function refresh() {
  revalidatePath("/ingredients");
  revalidatePath("/inventory");
  revalidatePath("/recipes");
  revalidatePath("/purchases");
}

/**
 * ساخت ماده اولیه جدید — از طریق RPC مشترک (همان مسیری که فرم خرید
 * استفاده می‌کند) تا جلوگیری از قلم تکراری در یک جا قفل باشد.
 */
export async function createIngredientAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requireAdminAction();
  const name = formText(formData, "name", 80);
  const unit = formText(formData, "unit", 10);
  const category = formText(formData, "category", 40);
  const threshold = parseNumberInput(formData.get("threshold"));
  if (name.length < 2 || !["g", "ml", "unit"].includes(unit)) {
    return actionError("ورودی نامعتبر است؛ نام، دسته و حد هشدار را بررسی کنید.");
  }
  const supabase = await getServerClient();
  const { error } = await supabase.rpc("quick_create_ingredient", {
    p_name: name,
    p_category: category || null,
    p_unit: unit,
    p_low_stock_threshold: Number.isFinite(threshold) && threshold >= 0 ? threshold : 0,
  });
  if (error) {
    return actionError(
      /تکراری/i.test(error.message)
        ? "ماده اولیه‌ای با همین نام قبلاً ثبت شده است."
        : friendlyError(error.message, "ذخیره تغییرات ناموفق بود."),
    );
  }
  refresh();
  return actionSuccess("ماده اولیه جدید ثبت شد.");
}

/** ویرایش مشخصات ماده اولیه (نام، دسته، حد هشدار، فعال/غیرفعال) */
export async function updateIngredientAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requireAdminAction();
  const id = formText(formData, "id", 40);
  const name = formText(formData, "name", 80);
  const category = formText(formData, "category", 40);
  const threshold = parseNumberInput(formData.get("threshold"));
  if (!isUuid(id) || name.length < 2 || !Number.isFinite(threshold) || threshold < 0) {
    return actionError("ورودی نامعتبر است؛ نام، دسته و حد هشدار را بررسی کنید.");
  }
  const db = getAdminClient();
  // جلوگیری از نام تکراری: مقایسه با همه نام‌ها (تعداد مواد محدود است)
  const { data: all } = await db.from("ingredients").select("id, name");
  const duplicate = (all ?? []).some(
    (row) => row.id !== id && String(row.name).trim().toLowerCase() === name.toLowerCase(),
  );
  if (duplicate) return actionError("ماده اولیه‌ای با همین نام قبلاً ثبت شده است.");

  const { error } = await db
    .from("ingredients")
    .update({
      name,
      category: category || "عمومی",
      low_stock_threshold: threshold,
      is_active: formData.get("isActive") === "on",
    })
    .eq("id", id);
  if (error) return actionError(friendlyError(error.message, "ذخیره تغییرات ناموفق بود."));
  refresh();
  return actionSuccess("مشخصات ماده اولیه به‌روزرسانی شد.");
}

/** افزودن اندازه بسته‌بندی برای یک ماده (برای خرید با واحد «بسته») */
export async function addPackSizeAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requireAdminAction();
  const ingredientId = formText(formData, "ingredientId", 40);
  const label = formText(formData, "label", 40);
  const baseQty = parseNumberInput(formData.get("baseQuantity"));
  if (!isUuid(ingredientId) || label.length < 1 || !Number.isFinite(baseQty) || baseQty <= 0) {
    return actionError("ورودی نامعتبر است؛ نام و مقدار پایه بسته را بررسی کنید.");
  }
  const db = getAdminClient();
  const { error } = await db.from("ingredient_pack_sizes").insert({
    ingredient_id: ingredientId,
    label,
    base_quantity: baseQty,
  });
  if (error) {
    return actionError(
      error.code === "23505"
        ? "اندازه بسته‌بندی با همین نام قبلاً ثبت شده است."
        : friendlyError(error.message, "ذخیره تغییرات ناموفق بود."),
    );
  }
  refresh();
  return actionSuccess("اندازه بسته‌بندی اضافه شد.");
}
