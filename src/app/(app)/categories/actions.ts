"use server";

import { revalidatePath } from "next/cache";
import { actionError, actionSuccess, type ActionState } from "@/lib/action-state";
import { requireAdminAction } from "@/lib/auth/action-guards";
import { friendlyError } from "@/lib/errors";
import { formText, isUuid, parseNumberInput } from "@/lib/format/parse";
import { getAdminClient } from "@/lib/supabase/admin";

function refresh() {
  revalidatePath("/categories");
  revalidatePath("/products");
  revalidatePath("/orders");
  revalidatePath("/analytics");
}

export async function createCategoryAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requireAdminAction();
  const name = formText(formData, "name", 60);
  if (name.length < 2) return actionError("نام دسته کوتاه یا نامعتبر است.");
  const db = getAdminClient();
  const { error } = await db.from("categories").insert({
    name,
    description: formText(formData, "description", 200) || null,
    sort_order: Math.trunc(parseNumberInput(formData.get("sortOrder")) || 0),
  });
  if (error) {
    return actionError(
      error.code === "23505"
        ? "دسته‌بندی با همین نام قبلاً ثبت شده است."
        : friendlyError(error.message, "ذخیره تغییرات ناموفق بود."),
    );
  }
  refresh();
  return actionSuccess("دسته‌بندی جدید ساخته شد.");
}

export async function updateCategoryAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requireAdminAction();
  const id = formText(formData, "id", 40);
  const name = formText(formData, "name", 60);
  if (!isUuid(id) || name.length < 2) return actionError("ورودی نامعتبر است.");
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
  if (error) {
    return actionError(
      error.code === "23505"
        ? "دسته‌بندی با همین نام قبلاً ثبت شده است."
        : friendlyError(error.message, "ذخیره تغییرات ناموفق بود."),
    );
  }
  refresh();
  return actionSuccess("دسته‌بندی به‌روزرسانی شد.");
}

export async function toggleCategoryAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requireAdminAction();
  const id = formText(formData, "id", 40);
  if (!isUuid(id)) return actionError("ورودی نامعتبر است.");
  const db = getAdminClient();
  const { data: cat } = await db.from("categories").select("is_active").eq("id", id).maybeSingle();
  if (!cat) return actionError("دسته‌بندی انتخابی پیدا نشد.");
  const { error } = await db.from("categories").update({ is_active: !cat.is_active }).eq("id", id);
  if (error) return actionError(friendlyError(error.message, "ذخیره تغییرات ناموفق بود."));
  refresh();
  return actionSuccess("دسته‌بندی به‌روزرسانی شد.");
}
