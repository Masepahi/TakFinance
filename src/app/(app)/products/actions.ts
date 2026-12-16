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
  return user;
}

function refresh() {
  revalidatePath("/products");
  revalidatePath("/recipes");
  revalidatePath("/");
}

export async function createCategoryAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const name = formText(formData, "name", 60);
  if (name.length < 2) redirect("/products?status=error-name");
  const db = getAdminClient();
  const { error } = await db.from("categories").insert({
    name,
    description: formText(formData, "description", 200) || null,
    sort_order: Math.trunc(parseNumberInput(formData.get("sortOrder")) || 0),
  });
  if (error) {
    redirect(`/products?status=${error.code === "23505" ? "error-duplicate" : "error-save"}`);
  }
  refresh();
  redirect("/products?status=category-created");
}

export async function toggleCategoryAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = formText(formData, "id", 40);
  if (!isUuid(id)) redirect("/products?status=error-invalid");
  const db = getAdminClient();
  const { data: cat } = await db.from("categories").select("is_active").eq("id", id).maybeSingle();
  if (!cat) redirect("/products?status=error-not-found");
  const { error } = await db.from("categories").update({ is_active: !cat.is_active }).eq("id", id);
  if (error) redirect("/products?status=error-save");
  refresh();
  redirect("/products?status=category-updated");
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

export async function createProductAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const payload = productPayload(formData);
  if (payload.name.length < 2) redirect("/products?status=error-name");
  if (!Number.isFinite(payload.price) || payload.price < 0) redirect("/products?status=error-price");
  const db = getAdminClient();
  const { error } = await db.from("products").insert(payload);
  if (error) redirect("/products?status=error-save");
  refresh();
  redirect("/products?status=product-created");
}

export async function updateProductAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = formText(formData, "id", 40);
  if (!isUuid(id)) redirect("/products?status=error-invalid");
  const payload = productPayload(formData);
  if (payload.name.length < 2) redirect("/products?status=error-name");
  if (!Number.isFinite(payload.price) || payload.price < 0) redirect("/products?status=error-price");
  const db = getAdminClient();
  const { error } = await db.from("products").update(payload).eq("id", id);
  if (error) redirect("/products?status=error-save");
  refresh();
  redirect("/products?status=product-updated");
}

export async function recalcCostsAction(): Promise<void> {
  await requireAdmin();
  const db = getAdminClient();
  const { error } = await db.rpc("recalc_product_costs");
  if (error) redirect("/products?status=error-save");
  refresh();
  redirect("/products?status=costs-recalculated");
}
