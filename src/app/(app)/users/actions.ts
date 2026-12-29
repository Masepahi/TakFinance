"use server";

/**
 * Server Actions مدیریت کاربران — فقط مدیر سیستم.
 *
 * امنیت در سه لایه:
 *  ۱. این اکشن‌ها نقش فراخواننده را از نشست واقعی (requireAdminAction) بررسی می‌کنند.
 *  ۲. عملیات Auth (ساخت کاربر) فقط با کلاینت admin و در سمت سرور انجام می‌شود.
 *  ۳. به‌روزرسانی پروفایل‌ها با RLS (سیاست profiles_update_admin) پشتیبانی می‌شود.
 *
 * نتیجهٔ همهٔ اکشن‌ها `ActionState` است؛ پیام‌ها با toast (useActionToast) نشان
 * داده می‌شوند. حذف کامل کاربر هرگز انجام نمی‌شود — فقط فعال/غیرفعال.
 */

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { actionError, actionSuccess, type ActionState } from "@/lib/action-state";
import { requireAdminAction } from "@/lib/auth/action-guards";
import { logAudit } from "@/lib/auth/audit";
import { isRole, wouldRemoveLastAdmin } from "@/lib/auth/roles";
import { isAdminClientConfigured, getAdminClient } from "@/lib/supabase/admin";
import { getServerClient } from "@/lib/supabase/server";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MIN_PASSWORD_LENGTH = 8;

interface ProfileRow {
  full_name: string | null;
  role: string | null;
  is_active: boolean | null;
}

async function countActiveAdmins(): Promise<number> {
  const supabase = await getServerClient();
  const { count } = await supabase
    .from("profiles")
    .select("id", { count: "exact", head: true })
    .eq("role", "admin")
    .eq("is_active", true);
  return count ?? 0;
}

/** ساخت کاربر جدید توسط مدیر (ایمیل تأییدشده، بدون نیاز به تأیید ایمیل). */
export async function createUserAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requireAdminAction();

  if (!isAdminClientConfigured()) {
    return actionError(
      "برای ساخت کاربر، کلید SUPABASE_SERVICE_ROLE_KEY باید در فایل ‎.env.local ثبت شده باشد.",
    );
  }

  const fullName = String(formData.get("fullName") ?? "").trim();
  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();
  const password = String(formData.get("password") ?? "");
  const roleRaw = String(formData.get("role") ?? "staff");

  if (fullName.length < 2) {
    return actionError("نام و نام خانوادگی را کامل وارد کنید.");
  }
  if (fullName.length > 80) {
    return actionError("نام و نام خانوادگی بیش از حد طولانی است.");
  }
  if (!EMAIL_PATTERN.test(email)) {
    return actionError("قالب ایمیل درست نیست.");
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    return actionError(
      `رمز عبور باید حداقل ${MIN_PASSWORD_LENGTH} کاراکتر باشد.`,
    );
  }
  if (!isRole(roleRaw)) {
    return actionError("نقش انتخاب‌شده معتبر نیست.");
  }

  let newUserId: string;

  try {
    const adminClient = getAdminClient();
    const { data: created, error: createError } =
      await adminClient.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name: fullName },
      });

    if (createError || !created.user) {
      const message = createError?.message.toLowerCase() ?? "";
      if (message.includes("already") || message.includes("registered")) {
        return actionError("کاربری با این ایمیل از قبل وجود دارد.");
      }
      return actionError(
        "ساخت کاربر ناموفق بود. جزئیات را در لاگ سرور ببینید.",
      );
    }

    newUserId = created.user.id;

    // تریگر handle_new_user پروفایل را با نقش پیش‌فرض ساخته است؛
    // نقش انتخابی مدیر را همین‌جا اعمال می‌کنیم.
    const { error: profileError } = await adminClient
      .from("profiles")
      .update({ full_name: fullName, role: roleRaw })
      .eq("id", newUserId);

    if (profileError) {
      console.error("createUser profile update failed:", profileError.message);
      return actionError(
        "کاربر در سیستم ورود ساخته شد اما تنظیم پروفایل ناموفق بود؛ دوباره تلاش کنید.",
      );
    }
  } catch (error) {
    console.error(
      "createUserAction failed:",
      error instanceof Error ? error.message : "unknown error",
    );
    return actionError("ارتباط با پایگاه داده برقرار نشد.");
  }

  await logAudit({
    action: "create",
    entityType: "user",
    entityId: newUserId,
    after: { email, full_name: fullName, role: roleRaw },
  });

  // ناوبری واقعی: بازگشت به فهرست کاربران با دادهٔ تازه (بدون ?status=).
  revalidatePath("/users");
  redirect("/users");
}

/** تغییر نقش یک کاربر. */
export async function updateUserRoleAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const actor = await requireAdminAction();

  const userId = String(formData.get("userId") ?? "");
  const roleRaw = String(formData.get("role") ?? "");

  if (!UUID_PATTERN.test(userId) || !isRole(roleRaw)) {
    return actionError("ورودی نامعتبر است.");
  }

  if (userId === actor.id && roleRaw !== actor.role) {
    return actionError("نمی‌توانید نقش حساب خودتان را تغییر دهید.");
  }

  // فقط دو نقش admin و staff مجاز است؛ isRole بالاتر این را تضمین کرده است.

  const supabase = await getServerClient();
  const { data: before, error: readError } = await supabase
    .from("profiles")
    .select("full_name, role, is_active")
    .eq("id", userId)
    .maybeSingle<ProfileRow>();

  if (readError || !before) {
    return actionError("کاربر موردنظر پیدا نشد.");
  }

  if (before.role === roleRaw) {
    return actionSuccess("نقش کاربر به‌روزرسانی شد.");
  }

  const wasActiveAdmin = before.role === "admin" && before.is_active === true;
  const willBeActiveAdmin = roleRaw === "admin" && before.is_active === true;
  if (wasActiveAdmin && !willBeActiveAdmin) {
    const adminCount = await countActiveAdmins();
    if (wouldRemoveLastAdmin(adminCount, wasActiveAdmin, willBeActiveAdmin)) {
      return actionError("حداقل یک مدیر فعال باید در سیستم باقی بماند.");
    }
  }

  const { error: updateError } = await supabase
    .from("profiles")
    .update({ role: roleRaw })
    .eq("id", userId);

  if (updateError) {
    console.error("updateUserRole failed:", updateError.message);
    return actionError("ذخیره تغییرات ناموفق بود. دوباره تلاش کنید.");
  }

  await logAudit({
    action: "update",
    entityType: "user",
    entityId: userId,
    before: { role: before.role, is_active: before.is_active },
    after: { role: roleRaw, is_active: before.is_active },
  });

  revalidatePath("/users");
  return actionSuccess("نقش کاربر به‌روزرسانی شد.");
}

/** فعال یا غیرفعال کردن حساب کاربر (بدون حذف؛ تاریخچه دست‌نخورده می‌ماند). */
export async function toggleUserActiveAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const actor = await requireAdminAction();

  const userId = String(formData.get("userId") ?? "");
  if (!UUID_PATTERN.test(userId)) {
    return actionError("ورودی نامعتبر است.");
  }
  if (userId === actor.id) {
    return actionError("نمی‌توانید حساب خودتان را غیرفعال کنید.");
  }

  const supabase = await getServerClient();
  const { data: before, error: readError } = await supabase
    .from("profiles")
    .select("full_name, role, is_active")
    .eq("id", userId)
    .maybeSingle<ProfileRow>();

  if (readError || !before) {
    return actionError("کاربر موردنظر پیدا نشد.");
  }

  const nextActive = !(before.is_active === true);

  if (!nextActive && before.role === "admin") {
    const adminCount = await countActiveAdmins();
    if (wouldRemoveLastAdmin(adminCount, true, false)) {
      return actionError("حداقل یک مدیر فعال باید در سیستم باقی بماند.");
    }
  }

  const { error: updateError } = await supabase
    .from("profiles")
    .update({ is_active: nextActive })
    .eq("id", userId);

  if (updateError) {
    console.error("toggleUserActive failed:", updateError.message);
    return actionError("ذخیره تغییرات ناموفق بود. دوباره تلاش کنید.");
  }

  await logAudit({
    action: nextActive ? "activate" : "deactivate",
    entityType: "user",
    entityId: userId,
    before: { role: before.role, is_active: before.is_active },
    after: { role: before.role, is_active: nextActive },
  });

  revalidatePath("/users");
  return actionSuccess(
    nextActive ? "حساب کاربر فعال شد." : "حساب کاربر غیرفعال شد.",
  );
}
