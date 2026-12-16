import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import {
  ArrowLeft,
  CircleCheck,
  Database,
  Info,
  Loader2,
  TriangleAlert,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { canRoleAccessHref } from "@/lib/navigation";
import { homePathForRole } from "@/lib/auth/roles";
import { getCurrentUser } from "@/lib/auth/session";
import { formatJalali } from "@/lib/date/jalali";
import { isSupabaseConfigured } from "@/lib/env";
import { moduleNavItems } from "@/lib/navigation";
import { roadmap, STATUS_LABELS, type RoadmapStatus } from "@/lib/roadmap";

/** برچسب وضعیت هر مرحله. */
function statusTone(status: RoadmapStatus) {
  if (status === "done") return "success" as const;
  if (status === "next") return "info" as const;
  return "neutral" as const;
}

/** شاخص‌های کلیدی که در مرحله M6 از پایگاه داده پر می‌شوند. */
const KPIS = [
  { label: "فروش امروز", hint: "تا مرحله M6" },
  { label: "سود ناخالص", hint: "تا مرحله M6" },
  { label: "تعداد سفارش", hint: "تا مرحله M4" },
  { label: "میانگین هر سفارش", hint: "تا مرحله M4" },
];

export default function DashboardPage() {
  return (
    <Suspense fallback={<DashboardFallback />}>
      <DashboardGate />
    </Suspense>
  );
}

function DashboardFallback() {
  return (
    <div className="flex items-center gap-2 rounded-xl border border-border bg-surface px-4 py-6 text-sm text-muted">
      <Loader2 aria-hidden className="h-4 w-4 animate-spin" />
      در حال بارگذاری داشبورد…
    </div>
  );
}

/**
 * کنترل دسترسی داشبورد (تحلیل‌ها و گزارش‌ها فقط برای مدیر).
 * کارمند (staff) به صفحه ثبت سفارش هدایت می‌شود.
 */
async function DashboardGate() {
  if (isSupabaseConfigured) {
    const user = await getCurrentUser();
    if (!user) {
      redirect("/login");
    }
    if (!canRoleAccessHref(user.role, "/")) {
      redirect(homePathForRole(user.role));
    }
  }
  return <DashboardContent />;
}

function DashboardContent() {
  return (
    <>
      <PageHeader
        title="داشبورد"
        description="نمای کلی فروش، سود و هشدارهای امروز کافه"
        badge={
          <Badge tone="warning">مرحله M6 — در حال توسعه</Badge>
        }
      />

      {/* شاخص‌های کلیدی */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {KPIS.map((kpi) => (
          <Card key={kpi.label} className="p-4">
            <p className="text-xs text-muted">{kpi.label}</p>
            <p className="mt-2 text-xl font-bold text-foreground">—</p>
            <p className="mt-1 text-[11px] text-muted">در انتظار داده ({kpi.hint})</p>
          </Card>
        ))}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        {/* نقشه راه */}
        <Card className="lg:col-span-2">
          <CardHeader
            title="نقشه راه پروژه"
            description="ترتیب پیاده‌سازی ماژول‌ها و وضعیت پیشرفت"
          />
          <CardBody>
            <ol className="space-y-2.5">
              {roadmap.map((milestone) => (
                <li
                  key={milestone.id}
                  className="flex items-start gap-3 rounded-lg border border-border bg-background px-3 py-2.5"
                >
                  <span
                    dir="ltr"
                    className="mt-0.5 shrink-0 rounded-md bg-surface px-1.5 py-0.5 text-xs font-bold text-foreground border border-border"
                  >
                    {milestone.id}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-foreground">
                        {milestone.title}
                      </span>
                      <Badge tone={statusTone(milestone.status)}>
                        {STATUS_LABELS[milestone.status]}
                      </Badge>
                    </div>
                    <p className="mt-0.5 text-xs text-muted">{milestone.summary}</p>
                  </div>
                </li>
              ))}
            </ol>
          </CardBody>
        </Card>

        <div className="space-y-4">
          {/* وضعیت سیستم */}
          <Card>
            <CardHeader title="وضعیت سیستم" />
            <CardBody className="space-y-3">
              <div className="flex items-start gap-2.5">
                <TodayDot />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground">تاریخ امروز</p>
                  <Suspense fallback={<TodayFallback />}>
                    <TodayLine />
                  </Suspense>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <span
                  aria-hidden
                  className={`mt-0.5 shrink-0 ${isSupabaseConfigured ? "text-success" : "text-warning"}`}
                >
                  {isSupabaseConfigured ? (
                    <CircleCheck className="h-4 w-4" />
                  ) : (
                    <TriangleAlert className="h-4 w-4" />
                  )}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground">اتصال پایگاه داده</p>
                  <p className="text-xs text-muted">
                    {isSupabaseConfigured
                      ? "Supabase پیکربندی شده است."
                      : "Supabase هنوز پیکربندی نشده است (مرحله M1)."}
                  </p>
                  <Link
                    href="/health"
                    className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                  >
                    مشاهده صفحه سلامت سیستم
                    <ArrowLeft aria-hidden className="h-3 w-3" />
                  </Link>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <Database aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-muted" />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground">داده‌های زنده</p>
                  <p className="text-xs text-muted">
                    هنوز به پایگاه داده وصل نیستیم؛ اعداد بالا پس از راه‌اندازی دیتابیس
                    واقعی می‌شوند.
                  </p>
                </div>
              </div>
            </CardBody>
          </Card>

          {/* دسترسی سریع */}
          <Card>
            <CardHeader title="دسترسی سریع" />
            <CardBody>
              <ul className="grid grid-cols-2 gap-2">
                {moduleNavItems.slice(1, 5).map((item) => {
                  const Icon = item.icon;
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        className="flex items-center gap-2 rounded-lg border border-border bg-background px-3 py-2.5 text-sm text-foreground hover:border-border-strong hover:bg-neutral-50"
                      >
                        <Icon aria-hidden className="h-4 w-4 shrink-0 text-primary" />
                        <span className="truncate">{item.label}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
              <p className="mt-3 flex items-start gap-1.5 text-[11px] text-muted">
                <Info aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                هیچ داده ساختگی در این صفحه نمایش داده نمی‌شود؛ اعداد واقعی پس از
                پیاده‌سازی ماژول‌های فروش و مالی ظاهر می‌شوند.
              </p>
            </CardBody>
          </Card>
        </div>
      </div>
    </>
  );
}

function TodayDot() {
  return (
    <span aria-hidden className="mt-0.5 shrink-0 text-muted">
      <Info className="h-4 w-4" />
    </span>
  );
}

function TodayFallback() {
  return (
    <span className="flex items-center gap-1.5 text-xs text-muted">
      <Loader2 aria-hidden className="h-3.5 w-3.5 animate-spin" />
      در حال محاسبه…
    </span>
  );
}

/** تاریخ امروز — در زمان درخواست محاسبه می‌شود (Cache Components). */
async function TodayLine() {
  await connection();
  const now = new Date();
  return (
    <p className="text-xs text-muted">
      {formatJalali(now, { style: "long", weekday: true })}
    </p>
  );
}
