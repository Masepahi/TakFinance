"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { logAudit } from "@/lib/auth/audit";
import { getCurrentUser } from "@/lib/auth/session";
import { tehranTodayKey } from "@/lib/date/range";
import { formText, isUuid, parseNumberInput } from "@/lib/format/parse";
import { getServerClient } from "@/lib/supabase/server";

function fail(message: string): never {
  redirect("/expenses?error=" + encodeURIComponent(message.slice(0, 200)));
}

function refresh() {
  revalidatePath("/expenses");
  revalidatePath("/finance");
  revalidatePath("/analytics");
  revalidatePath("/break-even");
  revalidatePath("/");
}

function readExpenseForm(formData: FormData) {
  const title = formText(formData, "title", 120);
  const amount = parseNumberInput(formData.get("amount"));
  const dateRaw = formText(formData, "incurredDate", 10);
  const categoryCode = formText(formData, "categoryCode", 40);
  const description = formText(formData, "description", 200);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(dateRaw) ? dateRaw : tehranTodayKey();
  return { title, amount, date, categoryCode, description };
}

/** تبدیل کد دسته (مثلاً rent) به شناسه + اعتبارسنجی وجود و فعال بودن */
async function resolveCategoryId(code: string): Promise<string | null> {
  if (!code) return null;
  const db = await getServerClient();
  const { data } = await db
    .from("expense_categories")
    .select("id")
    .eq("code", code)
    .eq("is_active", true)
    .maybeSingle();
  return data?.id ?? null;
}

export async function createExpenseAction(formData: FormData): Promise<void> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "admin") redirect("/orders");
  const { title, amount, date, categoryCode, description } = readExpenseForm(formData);
  const categoryId = await resolveCategoryId(categoryCode);
  if (!categoryId || !Number.isFinite(amount) || amount <= 0) {
    fail("دسته و مبلغ هزینه را درست وارد کنید.");
  }
  if (title.length < 2) fail("عنوان هزینه را وارد کنید (حداقل ۲ حرف).");

  const recurring = formData.get("isRecurring") === "on";
  const supabase = await getServerClient();
  const { data, error } = await supabase
    .from("expenses")
    .insert({
      title,
      category_id: categoryId,
      amount,
      incurred_date: date,
      description: description || null,
      is_recurring: recurring,
      recurrence: recurring ? "monthly" : "none",
      recorded_by: user.id,
    })
    .select("id")
    .single();
  if (error) fail("ثبت هزینه ناموفق بود؛ دوباره تلاش کنید.");
  await logAudit({
    action: "create",
    entityType: "expense",
    entityId: data?.id ?? null,
    after: { title, amount, category_id: categoryId, incurred_date: date },
  });
  refresh();
  redirect("/expenses?status=created");
}

export async function updateExpenseAction(formData: FormData): Promise<void> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "admin") redirect("/orders");
  const id = formText(formData, "id", 40);
  if (!isUuid(id)) fail("هزینه انتخابی معتبر نیست.");
  const { title, amount, date, categoryCode, description } = readExpenseForm(formData);
  const categoryId = await resolveCategoryId(categoryCode);
  if (!categoryId || !Number.isFinite(amount) || amount <= 0) {
    fail("دسته و مبلغ هزینه را درست وارد کنید.");
  }
  if (title.length < 2) fail("عنوان هزینه را وارد کنید (حداقل ۲ حرف).");

  const supabase = await getServerClient();
  const { data: before } = await supabase
    .from("expenses")
    .select("title, amount, category_id, incurred_date, description")
    .eq("id", id)
    .maybeSingle();
  if (!before) fail("هزینه انتخابی پیدا نشد.");
  const { error } = await supabase
    .from("expenses")
    .update({
      title,
      category_id: categoryId,
      amount,
      incurred_date: date,
      description: description || null,
    })
    .eq("id", id);
  if (error) fail("ویرایش هزینه ناموفق بود.");
  await logAudit({
    action: "update",
    entityType: "expense",
    entityId: id,
    before,
    after: { title, amount, category_id: categoryId, incurred_date: date, description: description || null },
  });
  refresh();
  redirect("/expenses?status=updated");
}

/** حذف هزینه — با ثبت کامل قبل/بعد در Audit Log (تاریخچه ممیزی حفظ می‌شود) */
export async function deleteExpenseAction(formData: FormData): Promise<void> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "admin") redirect("/orders");
  const id = formText(formData, "id", 40);
  if (!isUuid(id)) fail("هزینه انتخابی معتبر نیست.");

  const supabase = await getServerClient();
  const { data: before } = await supabase
    .from("expenses")
    .select("title, amount, category_id, incurred_date, description")
    .eq("id", id)
    .maybeSingle();
  if (!before) fail("هزینه انتخابی پیدا نشد.");
  const { error } = await supabase.from("expenses").delete().eq("id", id);
  if (error) fail("حذف هزینه ناموفق بود.");
  await logAudit({
    action: "delete",
    entityType: "expense",
    entityId: id,
    before,
    after: null,
  });
  refresh();
  redirect("/expenses?status=deleted");
}
