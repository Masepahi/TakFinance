"use server";

import { revalidatePath } from "next/cache";
import { actionError, actionSuccess, type ActionState } from "@/lib/action-state";
import { requireAdminAction } from "@/lib/auth/action-guards";
import { logAudit } from "@/lib/auth/audit";
import { friendlyError } from "@/lib/errors";
import { formText, isUuid, parseNumberInput } from "@/lib/format/parse";
import { getServerClient } from "@/lib/supabase/server";

const VALID_CATEGORIES = ["spoiled", "expired", "mistake", "spilled", "staff", "testing", "other"];

/** برچسب دسته‌ها — وقتی کاربر دلیل ننویسد، برچسب دسته به‌عنوان دلیل ثبت می‌شود. */
const CATEGORY_LABELS: Record<string, string> = {
  spoiled: "فاسد",
  expired: "منقضی",
  mistake: "اشتباه تهیه",
  spilled: "ریختن",
  staff: "مصرف پرسنل",
  testing: "تست",
  other: "سایر",
};

function refresh() {
  revalidatePath("/waste");
  revalidatePath("/inventory");
  revalidatePath("/analytics");
  revalidatePath("/");
}

export async function recordWasteAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireAdminAction();

  const targetType = formText(formData, "targetType", 20);
  const category = formText(formData, "category", 20);
  const quantity = parseNumberInput(formData.get("quantity"));
  const reasonInput = formText(formData, "reason", 200);
  // دلیل اختیاری شد: اگر خالی باشد برچسب دسته ثبت می‌شود (همیشه ≥۲ حرف معتبر)
  const reason = reasonInput.length >= 2 ? reasonInput : CATEGORY_LABELS[category] ?? "";
  if (!VALID_CATEGORIES.includes(category) || !Number.isFinite(quantity) || quantity <= 0 || reason.length < 2) {
    return actionError("ورودی‌های ثبت ضایعات را کامل کنید.");
  }
  const supabase = await getServerClient();

  // ---------- ضایعات محصول فروشی (بدون تغییر موجودی) ----------
  if (targetType === "product") {
    const productId = formText(formData, "productId", 40);
    if (!isUuid(productId)) {
      return actionError("محصول انتخابی معتبر نیست.");
    }
    const { data: product } = await supabase
      .from("products")
      .select("id, name, cost_cache")
      .eq("id", productId)
      .is("deleted_at", null)
      .maybeSingle();
    if (!product) {
      return actionError("محصول انتخابی پیدا نشد.");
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
      return actionError(friendlyError(error.message, "ثبت ضایعات محصول ناموفق بود."));
    }
    await logAudit({
      action: "create",
      entityType: "waste",
      entityId: productId,
      after: { target: "product", product_id: productId, quantity, category, reason, unit_cost: unitCost },
    });
    refresh();
    // موفقیتِ این مسیر قبلاً با کلید وضعیت created-product در آدرس گزارش می‌شد؛
    // اکنون با actionSuccess و toast (useActionToast در فرم) — بدون ناوبری.
    return actionSuccess("ضایعات محصول ثبت شد (هزینه بر اساس بهای تمام‌شده؛ بدون تغییر موجودی انبار).");
  }

  // ---------- ضایعات ماده اولیه (کسر خودکار موجودی) ----------
  const ingredientId = formText(formData, "ingredientId", 40);
  if (!isUuid(ingredientId)) {
    return actionError("ماده اولیه انتخابی معتبر نیست.");
  }
  const { error } = await supabase.rpc("record_waste", {
    p_ingredient_id: ingredientId,
    p_category: category,
    p_quantity: quantity,
    p_reason: reason,
  });
  if (error) {
    return actionError(friendlyError(error.message, "ثبت ضایعات ناموفق بود؛ موجودی ماده را بررسی کنید."));
  }
  refresh();
  return actionSuccess("ضایعات ماده اولیه ثبت شد و از موجودی کسر گردید.");
}
