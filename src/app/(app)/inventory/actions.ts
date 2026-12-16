"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { friendlyError } from "@/lib/errors";
import { formText, isUuid, parseNumberInput } from "@/lib/format/parse";
import { getAdminClient } from "@/lib/supabase/admin";

async function requireAdmin() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "admin") redirect("/orders");
}

function refresh() {
  revalidatePath("/inventory");
  revalidatePath("/recipes");
  revalidatePath("/purchases");
  revalidatePath("/");
}

export async function createIngredientAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const name = formText(formData, "name", 80);
  const unit = formText(formData, "unit", 10);
  const threshold = parseNumberInput(formData.get("threshold"));
  const supplierRaw = formText(formData, "supplierId", 40);
  if (name.length < 2 || !["g", "ml", "unit"].includes(unit)) redirect("/inventory?status=error-invalid");
  const db = getAdminClient();
  const { error } = await db.from("ingredients").insert({
    name,
    unit,
    low_stock_threshold: Number.isFinite(threshold) && threshold >= 0 ? threshold : 0,
    default_supplier_id: isUuid(supplierRaw) ? supplierRaw : null,
  });
  if (error) redirect("/inventory?status=error-save");
  refresh();
  redirect("/inventory?status=ingredient-created");
}

export async function updateIngredientAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = formText(formData, "id", 40);
  if (!isUuid(id)) redirect("/inventory?status=error-invalid");
  const threshold = parseNumberInput(formData.get("threshold"));
  const supplierRaw = formText(formData, "supplierId", 40);
  const name = formText(formData, "name", 80);
  if (name.length < 2 || !Number.isFinite(threshold) || threshold < 0) redirect("/inventory?status=error-invalid");
  const db = getAdminClient();
  const { error } = await db.from("ingredients").update({
    name,
    low_stock_threshold: threshold,
    default_supplier_id: isUuid(supplierRaw) ? supplierRaw : null,
    is_active: formData.get("isActive") === "on",
  }).eq("id", id);
  if (error) redirect("/inventory?status=error-save");
  refresh();
  redirect("/inventory?status=ingredient-updated");
}

export async function addPackSizeAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const ingredientId = formText(formData, "ingredientId", 40);
  const label = formText(formData, "label", 40);
  const baseQty = parseNumberInput(formData.get("baseQuantity"));
  if (!isUuid(ingredientId) || label.length < 1 || !Number.isFinite(baseQty) || baseQty <= 0) redirect("/inventory?status=error-invalid");
  const db = getAdminClient();
  const { error } = await db.from("ingredient_pack_sizes").insert({
    ingredient_id: ingredientId,
    label,
    base_quantity: baseQty,
  });
  if (error) redirect(`/inventory?status=${error.code === "23505" ? "error-duplicate" : "error-save"}`);
  refresh();
  redirect("/inventory?status=pack-added");
}

export async function adjustInventoryAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const ingredientId = formText(formData, "ingredientId", 40);
  const delta = parseNumberInput(formData.get("delta"));
  const reason = formText(formData, "reason", 200);
  if (!isUuid(ingredientId) || !Number.isFinite(delta) || delta === 0 || reason.length < 2) redirect("/inventory?status=error-invalid");
  const db = getAdminClient();
  const { error } = await db.rpc("adjust_inventory", {
    p_ingredient_id: ingredientId,
    p_delta: delta,
    p_reason: reason,
    p_packaging_type: formText(formData, "packagingType", 10) === "sealed" ? "sealed" : "opened",
    p_unit_count: Math.max(Math.trunc(parseNumberInput(formData.get("unitCount")) || 1), 1),
    p_pack_size_id: isUuid(formText(formData, "packSizeId", 40)) ? formText(formData, "packSizeId", 40) : null,
    p_expiry_date: formText(formData, "expiryDate", 10) || null,
  });
  if (error) redirect("/inventory?error=" + encodeURIComponent(friendlyError(error.message, "اصلاح موجودی ناموفق بود؛ مقدار و موجودی فعلی را بررسی کنید.")));
  refresh();
  redirect("/inventory?status=adjusted");
}
