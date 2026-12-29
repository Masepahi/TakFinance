"use server";

/**
 * Server Actions تنظیمات کافه — فقط مدیر سیستم.
 * کنترل دسترسی در سرور (requireAdminAction) + RLS (سیاست‌های settings و
 * payment_methods) روی هم. نتیجهٔ همهٔ اکشن‌ها `ActionState` است و feedback با
 * toast نشان داده می‌شود.
 *
 * روش‌های پرداخت حذف نمی‌شوند — فقط فعال/غیرفعال (سفارش‌های قبلی سالم می‌مانند).
 */

import { revalidatePath } from "next/cache";
import { actionError, actionSuccess, type ActionState } from "@/lib/action-state";
import { requireAdminAction } from "@/lib/auth/action-guards";
import { logAudit } from "@/lib/auth/audit";
import { getServerClient } from "@/lib/supabase/server";

const PAYMENT_CODE_PATTERN = /^[a-z][a-z0-9_]{1,29}$/;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** به‌روزرسانی اطلاعات پایه کافه. */
export async function updateSettingsAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const actor = await requireAdminAction();

  const cafeName = String(formData.get("cafeName") ?? "").trim();
  const lowStockAlertValue = formData.get("lowStockAlert");
  const lowStockAlert =
    lowStockAlertValue === "on" || lowStockAlertValue === "true";

  if (cafeName.length < 2) {
    return actionError("نام کافه را کامل وارد کنید (حداقل ۲ کاراکتر).");
  }
  if (cafeName.length > 80) {
    return actionError("نام کافه نباید بیش از ۸۰ کاراکتر باشد.");
  }

  try {
    const supabase = await getServerClient();
    const { error } = await supabase
      .from("settings")
      .update({
        cafe_name: cafeName,
        low_stock_alert: lowStockAlert,
        timezone: "Asia/Tehran",
        updated_by: actor.id,
      })
      .eq("id", true);

    if (error) {
      console.error("updateSettings failed:", error.message);
      return actionError("ذخیره تنظیمات ناموفق بود. دوباره تلاش کنید.");
    }
  } catch (error) {
    console.error(
      "updateSettingsAction failed:",
      error instanceof Error ? error.message : "unknown error",
    );
    return actionError("ارتباط با پایگاه داده برقرار نشد.");
  }

  await logAudit({
    action: "update",
    entityType: "settings",
    after: { cafe_name: cafeName, low_stock_alert: lowStockAlert },
  });

  revalidatePath("/settings");
  revalidatePath("/");
  return actionSuccess("تنظیمات کافه ذخیره شد.");
}

/** افزودن روش پرداخت جدید. */
export async function createPaymentMethodAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requireAdminAction();

  const name = String(formData.get("name") ?? "").trim();
  const rawCode = String(formData.get("code") ?? "").trim().toLowerCase();
  const code = PAYMENT_CODE_PATTERN.test(rawCode) ? rawCode : `method_${Date.now().toString(36)}${Math.floor(Math.random() * 900 + 100)}`;
  const sortOrderRaw = Number.parseInt(String(formData.get("sortOrder") ?? "0"), 10);
  const sortOrder = Number.isFinite(sortOrderRaw) ? sortOrderRaw : 0;

  if (name.length < 2 || name.length > 40) {
    return actionError("نام روش پرداخت باید بین ۲ تا ۴۰ کاراکتر باشد.");
  }

  try {
    const supabase = await getServerClient();
    const { data: created, error } = await supabase
      .from("payment_methods")
      .insert({ name, code, sort_order: sortOrder })
      .select("id")
      .single();

    if (error) {
      if (error.code === "23505") {
        return actionError("این کد قبلاً برای روش پرداخت دیگری استفاده شده است.");
      }
      console.error("createPaymentMethod failed:", error.message);
      return actionError("افزودن روش پرداخت ناموفق بود.");
    }

    await logAudit({
      action: "create",
      entityType: "payment_method",
      entityId: created?.id ?? null,
      after: { name, code, sort_order: sortOrder },
    });
  } catch (error) {
    console.error(
      "createPaymentMethodAction failed:",
      error instanceof Error ? error.message : "unknown error",
    );
    return actionError("ارتباط با پایگاه داده برقرار نشد.");
  }

  revalidatePath("/settings");
  return actionSuccess("روش پرداخت جدید اضافه شد.");
}

/** فعال / غیرفعال کردن روش پرداخت (حذف انجام نمی‌شود تا سفارش‌های قبلی سالم بمانند). */
export async function togglePaymentMethodAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requireAdminAction();

  const methodId = String(formData.get("methodId") ?? "");
  if (!UUID_PATTERN.test(methodId)) {
    return actionError("ورودی نامعتبر است.");
  }

  const supabase = await getServerClient();
  const { data: before, error: readError } = await supabase
    .from("payment_methods")
    .select("name, code, is_active")
    .eq("id", methodId)
    .maybeSingle<{ name: string; code: string; is_active: boolean }>();

  if (readError || !before) {
    return actionError("روش پرداخت موردنظر پیدا نشد.");
  }

  const nextActive = !before.is_active;

  const { error: updateError } = await supabase
    .from("payment_methods")
    .update({ is_active: nextActive })
    .eq("id", methodId);

  if (updateError) {
    console.error("togglePaymentMethod failed:", updateError.message);
    return actionError("ذخیره تغییرات ناموفق بود.");
  }

  await logAudit({
    action: nextActive ? "activate" : "deactivate",
    entityType: "payment_method",
    entityId: methodId,
    before: { name: before.name, is_active: before.is_active },
    after: { name: before.name, is_active: nextActive },
  });

  revalidatePath("/settings");
  return actionSuccess("وضعیت روش پرداخت به‌روزرسانی شد.");
}
