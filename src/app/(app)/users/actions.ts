"use server";

/**
 * Server Actions مدیریت کاربران — فقط مدیر سیستم.
 *
 * امنیت در سه لایه:
 *  ۱. این اکشن‌ها نقش فراخواننده را از نشست واقعی (getCurrentUser) بررسی می‌کنند.
 *  ۲. عملیات Auth (ساخت کاربر) فقط با کلاینت admin و در سمت سرور انجام می‌شود.
 *  ۳. به‌روزرسانی پروفایل‌ها با RLS (سیاست profiles_update_admin) پشتیبانی می‌شود.
 */

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { logAudit } from "@/lib/auth/audit";
import { canManageUsers, isRole, wouldRemoveLastAdmin } from "@/lib/auth/roles";
import { getCurrentUser, type SessionUser } from "@/lib/auth/session";
import type { UserActionState } from "@/lib/auth/types";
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

/** بررسی دسترسی مدیر؛ در صورت نبود دسترسی، خروج با هدایت انجام می‌شود. */
async function requireAdminActor(): Promise<SessionUser> {
  const actor = await getCurrentUser();
  if (!actor) redirect("/login");
  if (!canManageUsers(actor.role)) redirect("/users?status=error-denied");
  return actor;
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
  _previous: UserActionState,
  formData: FormData,
): Promise<UserActionState> {
  const actor = await getCurrentUser();
  if (!actor) return { error: "نشست شما معتبر نیست؛ دوباره وارد شوید." };
  if (!canManageUsers(actor.role)) return { error: "دسترسی غیرمجاز." };
  if (!isAdminClientConfigured()) {
    return {
      error:
        "برای ساخت کاربر، کلید SUPABASE_SERVICE_ROLE_KEY باید در فایل ‎.env.local ثبت شده باشد.",
    };
  }

  const fullName = String(formData.get("fullName") ?? "").trim();
  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();
  const password = String(formData.get("password") ?? "");
  const roleRaw = String(formData.get("role") ?? "staff");

  if (fullName.length < 2) {
    return { error: "نام و نام خانوادگی را کامل وارد کنید." };
  }
  if (fullName.length > 80) {
    return { error: "نام و نام خانوادگی بیش از حد طولانی است." };
  }
  if (!EMAIL_PATTERN.test(email)) {
    return { error: "قالب ایمیل درست نیست." };
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    return { error: `رمز عبور باید حداقل ${MIN_PASSWORD_LENGTH} کاراکتر باشد.` };
  }
  if (!isRole(roleRaw)) {
    return { error: "نقش انتخاب‌شده معتبر نیست." };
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
        return { error: "کاربری با این ایمیل از قبل وجود دارد." };
      }
      return { error: "ساخت کاربر ناموفق بود. جزئیات را در لاگ سرور ببینید." };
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
      return {
        error:
          "کاربر در سیستم ورود ساخته شد اما تنظیم پروفایل ناموفق بود؛ دوباره تلاش کنید.",
      };
    }
  } catch (error) {
    console.error(
      "createUserAction failed:",
      error instanceof Error ? error.message : "unknown error",
    );
    return { error: "ارتباط با پایگاه داده برقرار نشد." };
  }

  await logAudit({
    action: "create",
    entityType: "user",
    entityId: newUserId,
    after: { email, full_name: fullName, role: roleRaw },
  });

  revalidatePath("/users");
  redirect("/users?status=user-created");
}

/** تغییر نقش یک کاربر. */
export async function updateUserRoleAction(formData: FormData): Promise<void> {
  const actor = await requireAdminActor();

  const userId = String(formData.get("userId") ?? "");
  const roleRaw = String(formData.get("role") ?? "");

  if (!UUID_PATTERN.test(userId) || !isRole(roleRaw)) {
    redirect("/users?status=error-invalid");
  }

  if (userId === actor.id && roleRaw !== actor.role) {
    redirect("/users?status=error-self-role");
  }

  // فقط دو نقش admin و staff مجاز است؛ isRole بالاتر این را تضمین کرده است.

  const supabase = await getServerClient();
  const { data: before, error: readError } = await supabase
    .from("profiles")
    .select("full_name, role, is_active")
    .eq("id", userId)
    .maybeSingle<ProfileRow>();

  if (readError || !before) {
    redirect("/users?status=error-not-found");
  }

  if (before.role === roleRaw) {
    redirect("/users?status=role-updated");
  }

  const wasActiveAdmin = before.role === "admin" && before.is_active === true;
  const willBeActiveAdmin = roleRaw === "admin" && before.is_active === true;
  if (wasActiveAdmin && !willBeActiveAdmin) {
    const adminCount = await countActiveAdmins();
    if (wouldRemoveLastAdmin(adminCount, wasActiveAdmin, willBeActiveAdmin)) {
      redirect("/users?status=error-last-admin");
    }
  }

  const { error: updateError } = await supabase
    .from("profiles")
    .update({ role: roleRaw })
    .eq("id", userId);

  if (updateError) {
    redirect("/users?status=error-save");
  }

  await logAudit({
    action: "update",
    entityType: "user",
    entityId: userId,
    before: { role: before.role, is_active: before.is_active },
    after: { role: roleRaw, is_active: before.is_active },
  });

  revalidatePath("/users");
  redirect("/users?status=role-updated");
}

/** فعال یا غیرفعال کردن حساب کاربر (بدون حذف؛ تاریخچه دست‌نخورده می‌ماند). */
export async function toggleUserActiveAction(formData: FormData): Promise<void> {
  const actor = await requireAdminActor();

  const userId = String(formData.get("userId") ?? "");
  if (!UUID_PATTERN.test(userId)) {
    redirect("/users?status=error-invalid");
  }
  if (userId === actor.id) {
    redirect("/users?status=error-self-active");
  }

  const supabase = await getServerClient();
  const { data: before, error: readError } = await supabase
    .from("profiles")
    .select("full_name, role, is_active")
    .eq("id", userId)
    .maybeSingle<ProfileRow>();

  if (readError || !before) {
    redirect("/users?status=error-not-found");
  }

  const nextActive = !(before.is_active === true);

  if (!nextActive && before.role === "admin") {
    const adminCount = await countActiveAdmins();
    if (wouldRemoveLastAdmin(adminCount, true, false)) {
      redirect("/users?status=error-last-admin");
    }
  }

  const { error: updateError } = await supabase
    .from("profiles")
    .update({ is_active: nextActive })
    .eq("id", userId);

  if (updateError) {
    redirect("/users?status=error-save");
  }

  await logAudit({
    action: nextActive ? "activate" : "deactivate",
    entityType: "user",
    entityId: userId,
    before: { role: before.role, is_active: before.is_active },
    after: { role: before.role, is_active: nextActive },
  });

  revalidatePath("/users");
  redirect(`/users?status=${nextActive ? "activated" : "deactivated"}`);
}
