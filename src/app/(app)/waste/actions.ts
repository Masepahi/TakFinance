"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { friendlyError } from "@/lib/errors";
import { formText, isUuid, parseNumberInput } from "@/lib/format/parse";
import { getServerClient } from "@/lib/supabase/server";

export async function recordWasteAction(formData: FormData): Promise<void> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "admin") redirect("/orders");
  const ingredientId = formText(formData, "ingredientId", 40);
  const category = formText(formData, "category", 20);
  const quantity = parseNumberInput(formData.get("quantity"));
  const reason = formText(formData, "reason", 200);
  if (!isUuid(ingredientId) || !Number.isFinite(quantity) || quantity <= 0 || reason.length < 2) {
    redirect("/waste?error=" + encodeURIComponent("ورودی‌های ثبت ضایعات را کامل کنید."));
  }
  const supabase = await getServerClient();
  const { error } = await supabase.rpc("record_waste", {
    p_ingredient_id: ingredientId,
    p_category: category,
    p_quantity: quantity,
    p_reason: reason,
  });
  if (error) redirect("/waste?error=" + encodeURIComponent(friendlyError(error.message, "ثبت ضایعات ناموفق بود؛ موجودی ماده را بررسی کنید.")));
  revalidatePath("/waste");
  revalidatePath("/inventory");
  revalidatePath("/analytics");
  revalidatePath("/");
  redirect("/waste?status=created");
}
