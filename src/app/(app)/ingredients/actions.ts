"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { formText, isUuid, parseNumberInput } from "@/lib/format/parse";
import { getAdminClient } from "@/lib/supabase/admin";
import { getServerClient } from "@/lib/supabase/server";

async function requireAdmin() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "admin") redirect("/orders");
  return user;
}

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
export async function createIngredientAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const name = formText(formData, "name", 80);
  const unit = formText(formData, "unit", 10);
  const category = formText(formData, "category", 40);
  const threshold = parseNumberInput(formData.get("threshold"));
  if (name.length < 2 || !["g", "ml", "unit"].includes(unit)) {
    redirect("/ingredients?status=error-invalid");
  }
  const supabase = await getServerClient();
  const { error } = await supabase.rpc("quick_create_ingredient", {
    p_name: name,
    p_category: category || null,
    p_unit: unit,
    p_low_stock_threshold: Number.isFinite(threshold) && threshold >= 0 ? threshold : 0,
  });
  if (error) {
    redirect(
      `/ingredients?status=${/تکراری/i.test(error.message) ? "error-duplicate" : "error-save"}`,
    );
  }
  refresh();
  redirect("/ingredients?status=created");
}

/** ویرایش مشخصات ماده اولیه (نام، دسته، حد هشدار، فعال/غیرفعال) */
export async function updateIngredientAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = formText(formData, "id", 40);
  const name = formText(formData, "name", 80);
  const category = formText(formData, "category", 40);
  const threshold = parseNumberInput(formData.get("threshold"));
  if (!isUuid(id) || name.length < 2 || !Number.isFinite(threshold) || threshold < 0) {
    redirect("/ingredients?status=error-invalid");
  }
  const db = getAdminClient();
  // جلوگیری از نام تکراری: مقایسه با همه نام‌ها (تعداد مواد محدود است)
  const { data: all } = await db.from("ingredients").select("id, name");
  const duplicate = (all ?? []).some(
    (row) => row.id !== id && String(row.name).trim().toLowerCase() === name.toLowerCase(),
  );
  if (duplicate) redirect("/ingredients?status=error-duplicate");

  const { error } = await db
    .from("ingredients")
    .update({
      name,
      category: category || "عمومی",
      low_stock_threshold: threshold,
      is_active: formData.get("isActive") === "on",
    })
    .eq("id", id);
  if (error) redirect("/ingredients?status=error-save");
  refresh();
  redirect("/ingredients?status=updated");
}

/** افزودن اندازه بسته‌بندی برای یک ماده (برای خرید با واحد «بسته») */
export async function addPackSizeAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const ingredientId = formText(formData, "ingredientId", 40);
  const label = formText(formData, "label", 40);
  const baseQty = parseNumberInput(formData.get("baseQuantity"));
  if (!isUuid(ingredientId) || label.length < 1 || !Number.isFinite(baseQty) || baseQty <= 0) {
    redirect("/ingredients?status=error-invalid");
  }
  const db = getAdminClient();
  const { error } = await db.from("ingredient_pack_sizes").insert({
    ingredient_id: ingredientId,
    label,
    base_quantity: baseQty,
  });
  if (error) redirect(`/ingredients?status=${error.code === "23505" ? "error-duplicate" : "error-save"}`);
  refresh();
  redirect("/ingredients?status=pack-added");
}
