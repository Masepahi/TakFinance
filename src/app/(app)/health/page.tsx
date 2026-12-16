import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import {
  CircleCheck,
  Info,
  Loader2,
  Server,
  Settings,
  TriangleAlert,
  XCircle,
} from "lucide-react";
import { AccessDenied } from "@/components/ui/access-denied";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { canManageSettings } from "@/lib/auth/roles";
import { getCurrentUser } from "@/lib/auth/session";
import { getPublicConfigStatus, isSupabaseConfigured } from "@/lib/env";
import { getServerConfigStatus } from "@/lib/env.server";
import {
  runSystemChecks,
  summarize,
  type CheckStatus,
  type SystemCheck,
} from "@/lib/health";
import { APP_VERSION } from "@/lib/version";

export const metadata = {
  title: "سلامت سیستم",
};

const STATUS_META: Record<
  CheckStatus,
  { dot: string; label: string; tone: BadgeTone }
> = {
  ok: { dot: "bg-success", label: "سالم", tone: "success" },
  warning: { dot: "bg-warning", label: "نیاز به پیکربندی", tone: "warning" },
  error: { dot: "bg-danger", label: "خطا", tone: "danger" },
  unknown: { dot: "bg-neutral-400", label: "نامشخص", tone: "neutral" },
};

export default function HealthPage() {
  return (
    <Suspense fallback={<HealthFallback />}>
      <HealthGate />
    </Suspense>
  );
}

function HealthFallback() {
  return (
    <div className="flex items-center gap-2 rounded-xl border border-border bg-surface px-4 py-6 text-sm text-muted">
      <Loader2 aria-hidden className="h-4 w-4 animate-spin" />
      در حال بارگذاری وضعیت سیستم…
    </div>
  );
}

/** صفحه سلامت سیستم فقط برای مدیر است. */
async function HealthGate() {
  if (isSupabaseConfigured) {
    const user = await getCurrentUser();
    if (!user) {
      redirect("/login");
    }
    if (!canManageSettings(user.role)) {
      return (
        <AccessDenied description="صفحه سلامت سیستم فقط برای مدیر سیستم قابل مشاهده است." />
      );
    }
  }
  return <HealthContent />;
}

function HealthContent() {
  const pub = getPublicConfigStatus();
  const srv = getServerConfigStatus();

  return (
    <>
      <PageHeader
        title="سلامت سیستم"
        description="بررسی پیکربندی، اتصال و وضعیت اجرای برنامه"
        badge={<Badge tone="brand">مرحله M0</Badge>}
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="اطلاعات برنامه"
            description="این بخش ثابت است و از تنظیمات ساخت خوانده می‌شود"
          />
          <CardBody>
            <dl className="space-y-2.5 text-sm">
              <Row label="نام برنامه" value={pub.appName} />
              <Row label="نسخه" value={APP_VERSION} dir="ltr" />
              <Row label="منطقه زمانی گزارش‌ها" value={pub.timezone} dir="ltr" />
              <Row label="حالت اجرا" value={srv.nodeEnv} dir="ltr" />
              <Row
                label="پیکربندی Supabase"
                value={pub.supabaseReady ? "کامل" : "ناقص"}
                valueTone={pub.supabaseReady ? "text-success" : "text-warning"}
              />
            </dl>
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="بررسی‌های زنده"
            description="در زمان درخواست اجرا می‌شود"
          />
          <CardBody>
            <Suspense fallback={<ChecksFallback />}>
              <LiveChecks />
            </Suspense>
          </CardBody>
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader
          title="اگر چیزی پیکربندی نشده چه کنیم؟"
          description="این مراحل فقط یک بار لازم است"
        />
        <CardBody>
          <ol className="space-y-2 text-sm text-muted">
            <li className="flex gap-2">
              <StepNumber n={1} />
              <span>
                فایل <code dir="ltr" className="rounded bg-background px-1 py-0.5 text-xs">.env.example</code>{" "}
                را کپی کنید و نام آن را به{" "}
                <code dir="ltr" className="rounded bg-background px-1 py-0.5 text-xs">.env.local</code>{" "}
                بگذارید.
              </span>
            </li>
            <li className="flex gap-2">
              <StepNumber n={2} />
              <span>
                در پنل Supabase یک پروژه بسازید و آدرس و کلیدها را در آن فایل وارد کنید.
              </span>
            </li>
            <li className="flex gap-2">
              <StepNumber n={3} />
              <span>
                برنامه را دوباره اجرا کنید:{" "}
                <code dir="ltr" className="rounded bg-background px-1 py-0.5 text-xs">npm run dev</code>
              </span>
            </li>
          </ol>
          <p className="mt-3 flex items-start gap-1.5 text-xs text-muted">
            <Info aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            هیچ کلید محرمانه‌ای در این صفحه نمایش داده نمی‌شود؛ فقط «وجود» یا «نبودِ»
            هر مورد گزارش می‌شود.
          </p>
        </CardBody>
      </Card>
    </>
  );
}

function Row({
  label,
  value,
  dir,
  valueTone = "text-foreground",
}: {
  label: string;
  value: string;
  dir?: "ltr" | "rtl";
  valueTone?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-border pb-2 last:border-0 last:pb-0">
      <dt className="text-muted">{label}</dt>
      <dd className={`font-medium ${valueTone}`} dir={dir}>
        {value}
      </dd>
    </div>
  );
}

function StepNumber({ n }: { n: number }) {
  return (
    <span
      dir="ltr"
      className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary-soft text-xs font-bold text-primary"
    >
      {n}
    </span>
  );
}

function ChecksFallback() {
  return (
    <p className="flex items-center gap-2 text-sm text-muted">
      <Loader2 aria-hidden className="h-4 w-4 animate-spin" />
      در حال بررسی وضعیت…
    </p>
  );
}

/** بررسی‌هایی که به زمان درخواست نیاز دارند (network / env سمت سرور). */
async function LiveChecks() {
  await connection();
  const checks = await runSystemChecks();
  const overall = summarize(checks);

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <StatusIcon status={overall.status} />
        <span className="text-sm font-medium text-foreground">
          وضعیت کلی: {overall.label}
        </span>
        <Badge tone={STATUS_META[overall.status].tone}>
          {checks.filter((c) => c.status === "ok").length}/{checks.length} بررسی موفق
        </Badge>
      </div>

      <ul className="space-y-2">
        {checks.map((check) => (
          <CheckRow key={check.id} check={check} />
        ))}
      </ul>
    </div>
  );
}

function StatusIcon({ status }: { status: CheckStatus }) {
  if (status === "ok") return <CircleCheck aria-hidden className="h-4 w-4 text-success" />;
  if (status === "error") return <XCircle aria-hidden className="h-4 w-4 text-danger" />;
  if (status === "warning") return <TriangleAlert aria-hidden className="h-4 w-4 text-warning" />;
  return <Server aria-hidden className="h-4 w-4 text-muted" />;
}

function CheckRow({ check }: { check: SystemCheck }) {
  const meta = STATUS_META[check.status];
  return (
    <li className="flex items-start gap-2.5 rounded-lg border border-border bg-background px-3 py-2.5">
      <span aria-hidden className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${meta.dot}`} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium text-foreground">{check.label}</span>
          <Badge tone={meta.tone}>{meta.label}</Badge>
        </div>
        <p className="mt-0.5 text-xs text-muted">{check.detail}</p>
      </div>
      {check.status === "ok" ? (
        <Settings aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted" />
      ) : null}
    </li>
  );
}
