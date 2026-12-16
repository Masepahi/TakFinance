import { redirect } from "next/navigation";
import {
  CircleAlert,
  CircleCheck,
  Info,
  TriangleAlert,
  UserCog,
  UserCheck,
  UserX,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { AccessDenied } from "@/components/ui/access-denied";
import { UnconfiguredNotice } from "@/components/ui/unconfigured-notice";
import { isRole, canManageUsers, ROLES, ROLE_LABELS, type Role } from "@/lib/auth/roles";
import { getCurrentUser } from "@/lib/auth/session";
import { formatJalali } from "@/lib/date/jalali";
import { isSupabaseConfigured } from "@/lib/env";
import { isAdminClientConfigured, getAdminClient } from "@/lib/supabase/admin";
import { getServerClient } from "@/lib/supabase/server";
import { CreateUserForm } from "./create-user-form";
import { toggleUserActiveAction, updateUserRoleAction } from "./actions";

interface ProfileRow {
  id: string;
  full_name: string | null;
  role: string | null;
  phone: string | null;
  is_active: boolean | null;
  created_at: string;
}

const STATUS_MESSAGES: Record<
  string,
  { tone: "success" | "danger"; text: string }
> = {
  "user-created": { tone: "success", text: "کاربر جدید با موفقیت ساخته شد." },
  "role-updated": { tone: "success", text: "نقش کاربر به‌روزرسانی شد." },
  activated: { tone: "success", text: "حساب کاربر فعال شد." },
  deactivated: { tone: "success", text: "حساب کاربر غیرفعال شد." },
  "error-denied": { tone: "danger", text: "شما اجازه انجام این عملیات را ندارید." },
  "error-invalid": { tone: "danger", text: "ورودی نامعتبر است." },
  "error-not-found": { tone: "danger", text: "کاربر موردنظر پیدا نشد." },
  "error-self-role": {
    tone: "danger",
    text: "نمی‌توانید نقش حساب خودتان را تغییر دهید.",
  },
  "error-self-active": {
    tone: "danger",
    text: "نمی‌توانید حساب خودتان را غیرفعال کنید.",
  },
  "error-last-admin": {
    tone: "danger",
    text: "حداقل یک مدیر فعال باید در سیستم باقی بماند.",
  },
  "error-save": {
    tone: "danger",
    text: "ذخیره تغییرات ناموفق بود. دوباره تلاش کنید.",
  },
};

export async function UsersContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (!isSupabaseConfigured) {
    return (
      <UnconfiguredNotice
        description="مدیریت کاربران به پایگاه داده Supabase نیاز دارد. آدرس و کلید عمومی پروژه را در فایل ‎.env.local وارد کنید و برنامه را دوباره اجرا کنید."
      />
    );
  }

  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  if (!canManageUsers(user.role)) {
    return (
      <AccessDenied description="فقط مدیر سیستم می‌تواند کاربران و نقش‌ها را مدیریت کند." />
    );
  }

  const params = await searchParams;
  const statusKey = typeof params.status === "string" ? params.status : "";
  const statusMessage = STATUS_MESSAGES[statusKey];

  const supabase = await getServerClient();
  const { data: profilesData, error: profilesError } = await supabase
    .from("profiles")
    .select("id, full_name, role, phone, is_active, created_at")
    .order("created_at", { ascending: true });

  if (profilesError) {
    return (
      <Card className="mx-auto max-w-lg">
        <CardBody className="space-y-2 text-sm">
          <p className="font-semibold text-danger">خواندن فهرست کاربران ناموفق بود.</p>
          <p className="text-muted">
            بررسی کنید که مهاجرت‌های پایگاه داده اجرا شده‌اند و کاربر شما در جدول
            profiles نقش مدیر دارد. جزئیات فنی در لاگ سرور ثبت شد.
          </p>
        </CardBody>
      </Card>
    );
  }

  const profiles = (profilesData ?? []) as ProfileRow[];

  // ایمیل کاربران در auth.users است و فقط با کلاینت admin خوانده می‌شود.
  // اگر کلید service_role ثبت نشده باشد، فهرست بدون ایمیل نمایش داده می‌شود.
  const emailById = new Map<string, string>();
  let adminReady = isAdminClientConfigured();
  if (adminReady) {
    try {
      const adminClient = getAdminClient();
      const { data: list, error: listError } =
        await adminClient.auth.admin.listUsers({ page: 1, perPage: 200 });
      if (listError || !list?.users) {
        adminReady = false;
      } else {
        for (const authUser of list.users) {
          if (authUser.email) emailById.set(authUser.id, authUser.email);
        }
      }
    } catch (error) {
      adminReady = false;
      console.error(
        "listUsers failed:",
        error instanceof Error ? error.message : "unknown error",
      );
    }
  }

  const activeAdmins = profiles.filter(
    (p) => p.role === "admin" && p.is_active === true,
  ).length;

  return (
    <div className="space-y-4">
      {statusMessage ? (
        <div
          role="status"
          className={`flex items-start gap-2 rounded-lg border px-3 py-2.5 text-sm ${
            statusMessage.tone === "success"
              ? "border-success/20 bg-success-soft text-success"
              : "border-danger/20 bg-danger-soft text-danger"
          }`}
        >
          {statusMessage.tone === "success" ? (
            <CircleCheck aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <CircleAlert aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <span>{statusMessage.text}</span>
        </div>
      ) : null}

      <Card>
        <CardHeader
          title="ساخت کاربر جدید"
          description="حساب کاربری با ایمیل و رمز عبور اولیه ساخته می‌شود؛ نیازی به تأیید ایمیل نیست."
        />
        <CardBody>
          {adminReady ? (
            <CreateUserForm disabled={false} />
          ) : (
            <div className="space-y-3">
              <p className="flex items-start gap-2 rounded-lg border border-warning/30 bg-warning-soft px-3 py-2.5 text-xs leading-5 text-warning">
                <TriangleAlert aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  برای ساخت کاربر جدید و مشاهده ایمیل‌ها، کلید{" "}
                  <code dir="ltr" className="rounded bg-surface px-1 py-0.5">
                    SUPABASE_SERVICE_ROLE_KEY
                  </code>{" "}
                  باید در فایل ‎.env.local ثبت شده باشد. این کلید فقط در سمت سرور
                  استفاده می‌شود.
                </span>
              </p>
              <CreateUserForm disabled />
            </div>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title={`فهرست کاربران (${profiles.length})`}
          description="نقش‌ها و فعال بودن حساب‌ها را از اینجا مدیریت کنید. حذف کامل کاربر انجام نمی‌شود تا تاریخچه گزارش‌ها سالم بماند."
        />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-border bg-background text-xs text-muted">
                <th scope="col" className="px-4 py-2.5 text-start font-medium">
                  کاربر
                </th>
                <th scope="col" className="px-4 py-2.5 text-start font-medium">
                  نقش
                </th>
                <th scope="col" className="px-4 py-2.5 text-start font-medium">
                  وضعیت
                </th>
                <th scope="col" className="px-4 py-2.5 text-start font-medium">
                  تاریخ عضویت
                </th>
                <th scope="col" className="px-4 py-2.5 text-start font-medium">
                  فعال / غیرفعال
                </th>
              </tr>
            </thead>
            <tbody>
              {profiles.map((profile) => {
                const role: Role = isRole(profile.role) ? profile.role : "cashier";
                const isActive = profile.is_active === true;
                const isSelf = profile.id === user.id;
                const email = emailById.get(profile.id);
                const isLastActiveAdmin =
                  role === "admin" && isActive && activeAdmins <= 1;

                return (
                  <tr
                    key={profile.id}
                    className="border-b border-border last:border-0"
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span
                          aria-hidden
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-soft text-xs font-bold text-primary"
                        >
                          {(profile.full_name || "؟").trim().charAt(0)}
                        </span>
                        <div className="min-w-0">
                          <p className="flex items-center gap-1.5 font-medium text-foreground">
                            <span className="truncate">
                              {profile.full_name || "بدون نام"}
                            </span>
                            {isSelf ? (
                              <Badge tone="info" className="shrink-0">
                                شما
                              </Badge>
                            ) : null}
                          </p>
                          <p className="truncate text-xs text-muted" dir="ltr">
                            {email ?? "—"}
                          </p>
                        </div>
                      </div>
                    </td>

                    <td className="px-4 py-3">
                      <form
                        action={updateUserRoleAction}
                        className="flex items-center gap-1.5"
                      >
                        <input type="hidden" name="userId" value={profile.id} />
                        <select
                          name="role"
                          defaultValue={role}
                          disabled={isSelf}
                          aria-label={`نقش ${profile.full_name || "کاربر"}`}
                          className="rounded-md border border-border-strong bg-surface px-2 py-1.5 text-xs text-foreground focus:border-primary focus:outline-none disabled:bg-background disabled:text-muted"
                        >
                          {ROLES.map((r) => (
                            <option key={r} value={r}>
                              {ROLE_LABELS[r]}
                            </option>
                          ))}
                        </select>
                        <button
                          type="submit"
                          disabled={isSelf}
                          title={
                            isSelf
                              ? "نقش حساب خودتان را نمی‌توانید تغییر دهید"
                              : "ذخیره نقش"
                          }
                          className="inline-flex items-center gap-1 rounded-md border border-border bg-surface px-2 py-1.5 text-xs text-muted hover:border-border-strong hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <UserCog aria-hidden className="h-3.5 w-3.5" />
                          ثبت
                        </button>
                      </form>
                    </td>

                    <td className="px-4 py-3">
                      {isActive ? (
                        <Badge tone="success">فعال</Badge>
                      ) : (
                        <Badge tone="neutral">غیرفعال</Badge>
                      )}
                    </td>

                    <td className="whitespace-nowrap px-4 py-3 text-xs text-muted">
                      {formatJalali(profile.created_at, { style: "short" })}
                    </td>

                    <td className="px-4 py-3">
                      <form action={toggleUserActiveAction}>
                        <input type="hidden" name="userId" value={profile.id} />
                        <button
                          type="submit"
                          disabled={isSelf || (isLastActiveAdmin && isActive)}
                          title={
                            isSelf
                              ? "نمی‌توانید حساب خودتان را غیرفعال کنید"
                              : isLastActiveAdmin && isActive
                                ? "حداقل یک مدیر فعال باید باقی بماند"
                                : undefined
                          }
                          className="inline-flex items-center gap-1 rounded-md border border-border bg-surface px-2 py-1.5 text-xs text-muted hover:border-border-strong hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {isActive ? (
                            <>
                              <UserX aria-hidden className="h-3.5 w-3.5" />
                              غیرفعال‌سازی
                            </>
                          ) : (
                            <>
                              <UserCheck aria-hidden className="h-3.5 w-3.5" />
                              فعال‌سازی
                            </>
                          )}
                        </button>
                      </form>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <p className="flex items-start gap-1.5 text-xs text-muted">
        <Info aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        کنترل واقعی دسترسی در سطح پایگاه داده (سیاست‌های RLS) اعمال می‌شود؛ پنهان
        شدن دکمه‌ها فقط برای راحتی کار است. همه اقدامات حساس در تاریخچه ممیزی ثبت
        می‌شوند.
      </p>
    </div>
  );
}
