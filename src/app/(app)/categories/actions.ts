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
  revalidatePath("/categories");
  revalidatePath("/products");
  revalidatePath("/orders");
  revalidatePath("/analytics");
}

export async function createCategoryAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const name = formText(formData, "name", 60);
  if (name.length < 2) redirect("/categories?status=error-name");
  const db = getAdminClient();
  const { error } = await db.from("categories").insert({
    name,
    description: formText(formData, "description", 200) || null,
    sort_order: Math.trunc(parseNumberInput(formData.get("sortOrder")) || 0),
  });
  if (error) redirect(`/categories?status=${error.code === "23505" ? "error-duplicate" : "error-save"}`);
  refresh();
  redirect("/categories?status=created");
}

export async function updateCategoryAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = formText(formData, "id", 40);
  const name = formText(formData, "name", 60);
  if (!isUuid(id) || name.length < 2) redirect("/categories?status=error-invalid");
  const db = getAdminClient();
  const sortOrder = parseNumberInput(formData.get("sortOrder"));
  const { error } = await db
    .from("categories")
    .update({
      name,
      description: formText(formData, "description", 200) || null,
      sort_order: Number.isFinite(sortOrder) ? Math.trunc(sortOrder) : undefined,
    })
    .eq("id", id);
  if (error) redirect(`/categories?status=${error.code === "23505" ? "error-duplicate" : "error-save"}`);
  refresh();
  redirect("/categories?status=updated");
}

export async function toggleCategoryAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = formText(formData, "id", 40);
  if (!isUuid(id)) redirect("/categories?status=error-invalid");
  const db = getAdminClient();
  const { data: cat } = await db.from("categories").select("is_active").eq("id", id).maybeSingle();
  if (!cat) redirect("/categories?status=error-not-found");
  const { error } = await db.from("categories").update({ is_active: !cat.is_active }).eq("id", id);
  if (error) redirect("/categories?status=error-save");
  refresh();
  redirect("/categories?status=updated");
}
