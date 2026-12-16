"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { formText, isUuid, parseNumberInput } from "@/lib/format/parse";
import { getAdminClient } from "@/lib/supabase/admin";

async function requireAdmin() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "admin") redirect("/orders");
}

async function recalc() {
  const db = getAdminClient();
  await db.rpc("recalc_product_costs");
  revalidatePath("/recipes");
  revalidatePath("/products");
  revalidatePath("/");
}

export async function saveRecipeAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const productId = formText(formData, "productId", 40);
  if (!isUuid(productId)) redirect("/recipes?status=error-invalid");
  const yieldQty = parseNumberInput(formData.get("yieldQuantity"));
  if (!Number.isFinite(yieldQty) || yieldQty <= 0) redirect(`/recipes?product=${productId}&status=error-yield`);
  const db = getAdminClient();
  const { error } = await db.from("recipes").upsert(
    { product_id: productId, yield_quantity: yieldQty, notes: formText(formData, "notes", 300) || null },
    { onConflict: "product_id" },
  );
  if (error) redirect(`/recipes?product=${productId}&status=error-save`);
  await recalc();
  redirect(`/recipes?product=${productId}&status=saved`);
}

export async function addRecipeItemAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const productId = formText(formData, "productId", 40);
  const ingredientId = formText(formData, "ingredientId", 40);
  const quantity = parseNumberInput(formData.get("quantity"));
  if (!isUuid(productId) || !isUuid(ingredientId) || !Number.isFinite(quantity) || quantity <= 0) {
    redirect(`/recipes?product=${productId}&status=error-invalid`);
  }
  const db = getAdminClient();
  let { data: recipe } = await db.from("recipes").select("id").eq("product_id", productId).maybeSingle();
  if (!recipe) {
    const created = await db.from("recipes").insert({ product_id: productId, yield_quantity: 1 }).select("id").single();
    if (created.error || !created.data) redirect(`/recipes?product=${productId}&status=error-save`);
    recipe = created.data;
  }
  const { error } = await db.from("recipe_items").insert({ recipe_id: recipe.id, ingredient_id: ingredientId, quantity });
  if (error) redirect(`/recipes?product=${productId}&status=error-save`);
  await recalc();
  redirect(`/recipes?product=${productId}&status=item-added`);
}

export async function removeRecipeItemAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = formText(formData, "id", 40);
  const productId = formText(formData, "productId", 40);
  if (!isUuid(id)) redirect(`/recipes?product=${productId}&status=error-invalid`);
  const db = getAdminClient();
  const { error } = await db.from("recipe_items").delete().eq("id", id);
  if (error) redirect(`/recipes?product=${productId}&status=error-save`);
  await recalc();
  redirect(`/recipes?product=${productId}&status=item-removed`);
}
