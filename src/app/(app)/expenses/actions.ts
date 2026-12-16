"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { logAudit } from "@/lib/auth/audit";
import { getCurrentUser } from "@/lib/auth/session";
import { tehranTodayKey } from "@/lib/date/range";
import { formText, isUuid, parseNumberInput } from "@/lib/format/parse";
import { getServerClient } from "@/lib/supabase/server";

export async function createExpenseAction(formData: FormData): Promise<void> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "admin") redirect("/orders");
  const categoryId = formText(formData, "categoryId", 40);
  const amount = parseNumberInput(formData.get("amount"));
  const dateRaw = formText(formData, "incurredDate", 10);
  if (!isUuid(categoryId) || !Number.isFinite(amount) || amount <= 0) {
    redirect("/expenses?error=" + encodeURIComponent("دسته و مبلغ هزینه را درست وارد کنید."));
  }
  const recurring = formData.get("isRecurring") === "on";
  const supabase = await getServerClient();
  const { data, error } = await supabase
    .from("expenses")
    .insert({
      category_id: categoryId,
      amount,
      incurred_date: /^\d{4}-\d{2}-\d{2}$/.test(dateRaw) ? dateRaw : tehranTodayKey(),
      description: formText(formData, "description", 200) || null,
      is_recurring: recurring,
      recurrence: recurring ? "monthly" : "none",
      recorded_by: user.id,
    })
    .select("id")
    .single();
  if (error) redirect("/expenses?error=" + encodeURIComponent("ثبت هزینه ناموفق بود."));
  await logAudit({ action: "create", entityType: "expense", entityId: data?.id ?? null, after: { amount, category_id: categoryId } });
  revalidatePath("/expenses");
  revalidatePath("/analytics");
  revalidatePath("/break-even");
  revalidatePath("/");
  redirect("/expenses?status=created");
}
