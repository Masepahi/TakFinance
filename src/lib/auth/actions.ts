"use server";

/**
 * ورود و خروج — Server Actions.
 */

import { redirect } from "next/navigation";
import { logAudit } from "@/lib/auth/audit";
import { homePathForRole, isRole } from "@/lib/auth/roles";
import type { SignInState } from "@/lib/auth/types";
import { isSupabaseConfigured } from "@/lib/env";
import { getServerClient } from "@/lib/supabase/server";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function signInAction(
  _previous: SignInState,
  formData: FormData,
): Promise<SignInState> {
  if (!isSupabaseConfigured) {
    return {
      error:
        "اتصال Supabase هنوز پیکربندی نشده است. کلیدها را در فایل ‎.env.local وارد کنید و برنامه را دوباره اجرا کنید.",
    };
  }

  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();
  const password = String(formData.get("password") ?? "");

  if (!email || !password) {
    return { error: "ایمیل و رمز عبور را وارد کنید." };
  }

  if (!EMAIL_PATTERN.test(email)) {
    return { error: "قالب ایمیل درست نیست." };
  }

  let destination = "/";

  try {
    const supabase = await getServerClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error || !data.user) {
      // پیام عمداً کلی است تا وجود ایمیل به دیگران لو نرود.
      return { error: "ایمیل یا رمز عبور نادرست است." };
    }

    // کارمند پس از ورود به صفحه ثبت سفارش می‌رود؛ مدیر به داشبورد.
    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", data.user.id)
      .maybeSingle<{ role: string | null }>();

    const role = profile && isRole(profile.role) ? profile.role : "staff";
    destination = homePathForRole(role);

    await logAudit({ action: "login", entityType: "auth" });
  } catch (error) {
    console.error(
      "signInAction failed:",
      error instanceof Error ? error.message : "unknown error",
    );
    return {
      error:
        "ارتباط با سرور برقرار نشد. اتصال اینترنت و پیکربندی Supabase را بررسی کنید.",
    };
  }

  redirect(destination);
}

export async function signOutAction(): Promise<void> {
  if (isSupabaseConfigured) {
    try {
      const supabase = await getServerClient();
      await supabase.auth.signOut();
    } catch (error) {
      console.error(
        "signOutAction failed:",
        error instanceof Error ? error.message : "unknown error",
      );
    }
  }

  redirect("/login");
}
