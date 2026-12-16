import Link from "next/link";
import { KeyRound, LogOut, TriangleAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { signOutAction } from "@/lib/auth/actions";
import { ROLE_LABELS } from "@/lib/auth/roles";
import { getCurrentUser } from "@/lib/auth/session";
import { isSupabaseConfigured } from "@/lib/env";

/**
 * جعبه کاربر در پایین منوی کناری و کشوی موبایل (کامپوننت سمت سرور).
 *
 * باید داخل <Suspense> قرار بگیرد چون کوکی نشست را می‌خواند (Cache Components).
 */
export async function UserBox() {
  if (!isSupabaseConfigured) {
    return (
      <Link
        href="/health"
        className="flex items-center gap-2 rounded-lg border border-warning/30 bg-warning-soft px-2.5 py-2 text-[11px] leading-5 text-warning hover:brightness-95"
      >
        <TriangleAlert aria-hidden className="h-4 w-4 shrink-0" />
        <span>حالت بدون پایگاه داده — راهنمای اتصال</span>
      </Link>
    );
  }

  const user = await getCurrentUser();

  if (!user) {
    return (
      <Link
        href="/login"
        className="flex items-center gap-2 rounded-lg border border-border bg-background px-2.5 py-2 text-xs text-muted hover:text-foreground"
      >
        <KeyRound aria-hidden className="h-4 w-4 shrink-0" />
        <span>نشست معتبر نیست — ورود مجدد</span>
      </Link>
    );
  }

  return (
    <div className="rounded-lg border border-border bg-background p-2.5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-xs font-semibold text-foreground">
            {user.fullName}
          </p>
          <p className="mt-0.5 truncate text-[11px] text-muted" dir="ltr">
            {user.email}
          </p>
        </div>
        <Badge tone="brand" className="shrink-0">
          {ROLE_LABELS[user.role]}
        </Badge>
      </div>
      <form action={signOutAction} className="mt-2">
        <button
          type="submit"
          className="flex w-full items-center justify-center gap-1.5 rounded-md border border-border bg-surface px-2 py-1.5 text-xs text-muted hover:border-border-strong hover:text-foreground"
        >
          <LogOut aria-hidden className="h-3.5 w-3.5" />
          خروج از حساب
        </button>
      </form>
    </div>
  );
}

/** اسکلت بارگذاری برای UserBox داخل Suspense. */
export function UserBoxSkeleton() {
  return (
    <div
      aria-hidden
      className="h-[76px] animate-pulse rounded-lg border border-border bg-background"
    />
  );
}
