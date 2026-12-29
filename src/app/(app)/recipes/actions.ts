"use server";

import { revalidatePath } from "next/cache";
import { actionError, actionSuccess, type ActionState } from "@/lib/action-state";
import { requireAdminAction } from "@/lib/auth/action-guards";
import { friendlyError } from "@/lib/errors";
import { formText, isUuid, parseNumberInput } from "@/lib/format/parse";
import { getAdminClient } from "@/lib/supabase/admin";

async function recalc() {
  const db = getAdminClient();
  await db.rpc("recalc_product_costs");
  revalidatePath("/recipes");
  revalidatePath("/products");
  revalidatePath("/");
}

export async function saveRecipeAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requireAdminAction();
  const productId = formText(formData, "productId", 40);
  if (!isUuid(productId)) return actionError("ورودی نامعتبر است.");
  const yieldQty = parseNumberInput(formData.get("yieldQuantity"));
  if (!Number.isFinite(yieldQty) || yieldQty <= 0) {
    return actionError("مقدار خروجی دستور پخت باید بیشتر از صفر باشد.");
  }
  const db = getAdminClient();
  const { error } = await db.from("recipes").upsert(
    { product_id: productId, yield_quantity: yieldQty, notes: formText(formData, "notes", 300) || null },
    { onConflict: "product_id" },
  );
  if (error) return actionError(friendlyError(error.message, "ذخیره تغییرات ناموفق بود."));
  await recalc();
  return actionSuccess("دستور پخت ذخیره شد.");
}

export async function addRecipeItemAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requireAdminAction();
  const productId = formText(formData, "productId", 40);
  const ingredientId = formText(formData, "ingredientId", 40);
  const quantity = parseNumberInput(formData.get("quantity"));
  if (!isUuid(productId) || !isUuid(ingredientId) || !Number.isFinite(quantity) || quantity <= 0) {
    return actionError("ورودی نامعتبر است.");
  }
  const db = getAdminClient();
  let { data: recipe } = await db.from("recipes").select("id").eq("product_id", productId).maybeSingle();
  if (!recipe) {
    const created = await db.from("recipes").insert({ product_id: productId, yield_quantity: 1 }).select("id").single();
    if (created.error || !created.data) {
      return actionError(friendlyError(created.error?.message, "ذخیره تغییرات ناموفق بود."));
    }
    recipe = created.data;
  }
  const { error } = await db.from("recipe_items").insert({ recipe_id: recipe.id, ingredient_id: ingredientId, quantity });
  if (error) return actionError(friendlyError(error.message, "ذخیره تغییرات ناموفق بود."));
  await recalc();
  return actionSuccess("ماده اولیه به دستور پخت اضافه شد.");
}

export async function removeRecipeItemAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requireAdminAction();
  const id = formText(formData, "id", 40);
  if (!isUuid(id)) return actionError("ورودی نامعتبر است.");
  const db = getAdminClient();
  const { error } = await db.from("recipe_items").delete().eq("id", id);
  if (error) return actionError(friendlyError(error.message, "ذخیره تغییرات ناموفق بود."));
  await recalc();
  return actionSuccess("ماده اولیه حذف شد.");
}
