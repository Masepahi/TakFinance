"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { logAudit } from "@/lib/auth/audit";
import { getCurrentUser } from "@/lib/auth/session";
import { tehranTodayKey } from "@/lib/date/range";
import { formText, isUuid, parseNumberInput } from "@/lib/format/parse";
import { getServerClient } from "@/lib/supabase/server";

function fail(message: string): never {
  redirect("/inventory?error=" + encodeURIComponent(message.slice(0, 200)));
}

function refresh() {
  revalidatePath("/inventory");
  revalidatePath("/ingredients");
  revalidatePath("/recipes");
  revalidatePath("/products");
  revalidatePath("/");
}

/**
 * اصلاح موجودی بر اساس مقدار واقعی به واحد پایه هر ماده.
 * - تاریخ شمسی ورودی (فیلد پنهان میلادی) به timestamptz تبدیل می‌شود.
 * - مقدار نهایی در سرور دوباره محاسبه و از منفی شدن جلوگیری می‌شود
 *   (خطای نهایی هم در _consume_stock در پایگاه داده قفل است).
 * - تاریخچه در inventory_movements با occurred_at ثبت می‌شود.
 */
export async function adjustInventoryAction(formData: FormData): Promise<void> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "admin") redirect("/orders");

  const ingredientId = formText(formData, "ingredientId", 40);
  const direction = formText(formData, "direction", 10);
  const amount = parseNumberInput(formData.get("amount"));
  const reason = formText(formData, "reason", 200);
  const dateRaw = formText(formData, "adjustedDate", 10);

  if (!isUuid(ingredientId)) fail("ماده اولیه انتخابی معتبر نیست.");
  if (direction !== "increase" && direction !== "decrease") fail("نوع اصلاح را انتخاب کنید.");
  if (!Number.isFinite(amount) || amount <= 0) fail("مقدار اصلاح باید عددی بزرگ‌تر از صفر باشد.");
  if (reason.length < 2) fail("دلیل اصلاح موجودی الزامی است.");
  // قرارداد استاندارد JalaliDateInput: فیلد پنهان همیشه «کلید میلادی yyyy-mm-dd»
  // می‌فرستد (تبدیل شمسی→میلادی فقط یک‌بار در کلاینت انجام شده)؛ اینجا فقط
  // اعتبارسنجی می‌شود — تبدیل دوباره باعث خطای «تاریخ شمسی معتبر نیست» می‌شد.
  const dateKey = /^\d{4}-\d{2}-\d{2}$/.test(dateRaw) ? dateRaw : tehranTodayKey();
  if (dateRaw && !/^\d{4}-\d{2}-\d{2}$/.test(dateRaw)) {
    fail("تاریخ اصلاح معتبر نیست؛ تاریخ را مانند ۱۴۰۵/۱۰/۰۱ (شمسی) وارد کنید.");
  }

  const supabase = await getServerClient();

  // اعتبارسنجی سمت سرور: موجودی فعلی و مقدار نهایی (جلوگیری از منفی شدن)
  const { data: ing } = await supabase
    .from("ingredients")
    .select("id, name, unit")
    .eq("id", ingredientId)
    .maybeSingle();
  if (!ing) fail("ماده اولیه انتخابی پیدا نشد.");
  const { data: stockRows } = await supabase
    .from("inventory_items")
    .select("quantity")
    .eq("ingredient_id", ingredientId)
    .gt("quantity", 0);
  const currentQty = (stockRows ?? []).reduce((s, r) => s + Number(r.quantity), 0);
  const delta = direction === "increase" ? amount : -amount;
  if (currentQty + delta < 0) {
    fail(`موجودی کافی نیست؛ موجودی فعلی ${currentQty} است و کاهش ${amount} باعث منفی شدن می‌شود.`);
  }

  const { error } = await supabase.rpc("adjust_inventory_dated", {
    p_ingredient_id: ingredientId,
    p_delta: delta,
    p_reason: reason,
    p_adjusted_date: dateKey,
  });
  if (error) {
    fail(
      /موجودی کافی/i.test(error.message)
        ? error.message
        : "اصلاح موجودی ناموفق بود؛ مقدار و موجودی فعلی را بررسی کنید.",
    );
  }
  await logAudit({
    action: "adjust",
    entityType: "inventory",
    entityId: ingredientId,
    after: { delta, date: dateKey, reason, final: currentQty + delta },
  });
  refresh();
  redirect("/inventory?status=adjusted");
}
