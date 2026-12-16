"use server";

/**
 * Server Actions تنظیمات کافه — فقط مدیر و سرپرست.
 * کنترل دسترسی در سرور + RLS (سیاست‌های settings و payment_methods) روی هم.
 */

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { logAudit } from "@/lib/auth/audit";
import { canManageSettings } from "@/lib/auth/roles";
import { getCurrentUser } from "@/lib/auth/session";
import type { SettingsActionState } from "@/lib/auth/types";
import { getServerClient } from "@/lib/supabase/server";

const PAYMENT_CODE_PATTERN = /^[a-z][a-z0-9_]{1,29}$/;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** به‌روزرسانی اطلاعات پایه کافه. */
export async function updateSettingsAction(
  _previous: SettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  const actor = await getCurrentUser();
  if (!actor) return { error: "نشست شما معتبر نیست؛ دوباره وارد شوید." };
  if (!canManageSettings(actor.role)) return { error: "دسترسی غیرمجاز." };

  const cafeName = String(formData.get("cafeName") ?? "").trim();
  const lowStockAlertValue = formData.get("lowStockAlert");
  const lowStockAlert =
    lowStockAlertValue === "on" || lowStockAlertValue === "true";

  if (cafeName.length < 2) {
    return { error: "نام کافه را کامل وارد کنید (حداقل ۲ کاراکتر)." };
  }
  if (cafeName.length > 80) {
    return { error: "نام کافه نباید بیش از ۸۰ کاراکتر باشد." };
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
      return { error: "ذخیره تنظیمات ناموفق بود. دوباره تلاش کنید." };
    }
  } catch (error) {
    console.error(
      "updateSettingsAction failed:",
      error instanceof Error ? error.message : "unknown error",
    );
    return { error: "ارتباط با پایگاه داده برقرار نشد." };
  }

  await logAudit({
    action: "update",
    entityType: "settings",
    after: { cafe_name: cafeName, low_stock_alert: lowStockAlert },
  });

  revalidatePath("/settings");
  revalidatePath("/");
  redirect("/settings?status=settings-saved");
}

/** افزودن روش پرداخت جدید. */
export async function createPaymentMethodAction(
  _previous: SettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  const actor = await getCurrentUser();
  if (!actor) return { error: "نشست شما معتبر نیست؛ دوباره وارد شوید." };
  if (!canManageSettings(actor.role)) return { error: "دسترسی غیرمجاز." };

  const name = String(formData.get("name") ?? "").trim();
  const code = String(formData.get("code") ?? "")
    .trim()
    .toLowerCase();
  const sortOrderRaw = Number.parseInt(String(formData.get("sortOrder") ?? "0"), 10);
  const sortOrder = Number.isFinite(sortOrderRaw) ? sortOrderRaw : 0;

  if (name.length < 2 || name.length > 40) {
    return { error: "نام روش پرداخت باید بین ۲ تا ۴۰ کاراکتر باشد." };
  }
  if (!PAYMENT_CODE_PATTERN.test(code)) {
    return {
      error:
        "کد روش پرداخت باید با حرف انگلیسی کوچک شروع شود و فقط شامل حروف کوچک، عدد و _ باشد (۲ تا ۳۰ کاراکتر).",
    };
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
        return { error: "این کد قبلاً برای روش پرداخت دیگری استفاده شده است." };
      }
      console.error("createPaymentMethod failed:", error.message);
      return { error: "افزودن روش پرداخت ناموفق بود." };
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
    return { error: "ارتباط با پایگاه داده برقرار نشد." };
  }

  revalidatePath("/settings");
  redirect("/settings?status=payment-created");
}

/** فعال / غیرفعال کردن روش پرداخت (حذف انجام نمی‌شود تا سفارش‌های قبلی سالم بمانند). */
export async function togglePaymentMethodAction(formData: FormData): Promise<void> {
  const actor = await getCurrentUser();
  if (!actor) redirect("/login");
  if (!canManageSettings(actor.role)) redirect("/settings?status=error-denied");

  const methodId = String(formData.get("methodId") ?? "");
  if (!UUID_PATTERN.test(methodId)) {
    redirect("/settings?status=error-invalid");
  }

  const supabase = await getServerClient();
  const { data: before, error: readError } = await supabase
    .from("payment_methods")
    .select("name, code, is_active")
    .eq("id", methodId)
    .maybeSingle<{ name: string; code: string; is_active: boolean }>();

  if (readError || !before) {
    redirect("/settings?status=error-not-found");
  }

  const nextActive = !before.is_active;

  const { error: updateError } = await supabase
    .from("payment_methods")
    .update({ is_active: nextActive })
    .eq("id", methodId);

  if (updateError) {
    redirect("/settings?status=error-save");
  }

  await logAudit({
    action: nextActive ? "activate" : "deactivate",
    entityType: "payment_method",
    entityId: methodId,
    before: { name: before.name, is_active: before.is_active },
    after: { name: before.name, is_active: nextActive },
  });

  revalidatePath("/settings");
  redirect("/settings?status=payment-toggled");
}
