"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { logAudit } from "@/lib/auth/audit";
import { getCurrentUser } from "@/lib/auth/session";
import { friendlyError } from "@/lib/errors";
import { formText, isUuid, parseNumberInput } from "@/lib/format/parse";
import { getServerClient } from "@/lib/supabase/server";

const VALID_CATEGORIES = ["spoiled", "expired", "mistake", "spilled", "staff", "testing", "other"];

function refresh() {
  revalidatePath("/waste");
  revalidatePath("/inventory");
  revalidatePath("/analytics");
  revalidatePath("/");
}

export async function recordWasteAction(formData: FormData): Promise<void> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "admin") redirect("/orders");

  const targetType = formText(formData, "targetType", 20);
  const category = formText(formData, "category", 20);
  const quantity = parseNumberInput(formData.get("quantity"));
  const reason = formText(formData, "reason", 200);
  if (!VALID_CATEGORIES.includes(category) || !Number.isFinite(quantity) || quantity <= 0 || reason.length < 2) {
    redirect("/waste?error=" + encodeURIComponent("ورودی‌های ثبت ضایعات را کامل کنید."));
  }
  const supabase = await getServerClient();

  // ---------- ضایعات محصول فروشی (بدون تغییر موجودی) ----------
  if (targetType === "product") {
    const productId = formText(formData, "productId", 40);
    if (!isUuid(productId)) {
      redirect("/waste?error=" + encodeURIComponent("محصول انتخابی معتبر نیست."));
    }
    const { data: product } = await supabase
      .from("products")
      .select("id, name, cost_cache")
      .eq("id", productId)
      .is("deleted_at", null)
      .maybeSingle();
    if (!product) {
      redirect("/waste?error=" + encodeURIComponent("محصول انتخابی پیدا نشد."));
    }
    const unitCost = Number(product.cost_cache ?? 0);
    const { error } = await supabase.from("waste_records").insert({
      ingredient_id: null,
      product_id: productId,
      category,
      quantity,
      unit_cost: unitCost >= 0 ? unitCost : 0,
      reason,
      recorded_by: user.id,
    });
    if (error) {
      redirect("/waste?error=" + encodeURIComponent(friendlyError(error.message, "ثبت ضایعات محصول ناموفق بود.")));
    }
    await logAudit({
      action: "create",
      entityType: "waste",
      entityId: productId,
      after: { target: "product", product_id: productId, quantity, category, reason, unit_cost: unitCost },
    });
    refresh();
    redirect("/waste?status=created-product");
  }

  // ---------- ضایعات ماده اولیه (کسر خودکار موجودی) ----------
  const ingredientId = formText(formData, "ingredientId", 40);
  if (!isUuid(ingredientId)) {
    redirect("/waste?error=" + encodeURIComponent("ماده اولیه انتخابی معتبر نیست."));
  }
  const { error } = await supabase.rpc("record_waste", {
    p_ingredient_id: ingredientId,
    p_category: category,
    p_quantity: quantity,
    p_reason: reason,
  });
  if (error) redirect("/waste?error=" + encodeURIComponent(friendlyError(error.message, "ثبت ضایعات ناموفق بود؛ موجودی ماده را بررسی کنید.")));
  refresh();
  redirect("/waste?status=created");
}
