import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Construction } from "lucide-react";
import { AccessDenied } from "@/components/ui/access-denied";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { canRoleAccessHref } from "@/lib/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { isSupabaseConfigured } from "@/lib/env";
import { milestoneLabel, type NavItem } from "@/lib/navigation";

/**
 * صفحه جای‌نگهدار برای ماژول‌هایی که هنوز پیاده‌سازی نشده‌اند.
 *
 * هدف: صفحه واقعی و قابل پیمایش است (نه طرح ماکت)، و صادقانه وضعیت ماژول
 * و آنچه قرار است پیاده‌سازی شود را نشان می‌دهد. هیچ داده ساختگی‌ای نمایش داده نمی‌شود.
 *
 * دسترسی: وقتی Supabase پیکربندی شده باشد، نقش کاربر در سرور بررسی می‌شود؛
 * کارمند (staff) خارج از دو ماژول مجازش (سفارش و خرید) پیام «دسترسی محدود»
 * می‌بیند. بررسی داخل <Suspense> است تا پوسته استاتیک حفظ شود.
 */
export function PlaceholderPage({ item }: { item: NavItem }) {
  return (
    <Suspense fallback={<PlaceholderHeader item={item} />}>
      <PlaceholderContent item={item} />
    </Suspense>
  );
}

function PlaceholderHeader({ item }: { item: NavItem }) {
  return (
    <PageHeader
      title={item.label}
      description={item.description}
      badge={
        <Badge tone="warning">{milestoneLabel(item.milestone)} — در حال توسعه</Badge>
      }
    />
  );
}

async function PlaceholderContent({ item }: { item: NavItem }) {
  if (isSupabaseConfigured) {
    const user = await getCurrentUser();
    if (!user) {
      redirect("/login");
    }
    if (!canRoleAccessHref(user.role, item.href)) {
      return (
        <AccessDenied description="نقش کارمند فقط به ثبت سفارش و ثبت خرید دسترسی دارد. برای این بخش با مدیر سیستم تماس بگیرید." />
      );
    }
  }

  const Icon = item.icon;

  return (
    <>
      <PlaceholderHeader item={item} />

      <div className="grid gap-4">
        <Card>
          <CardHeader
            title="این بخش هنوز فعال نشده است"
            description="نقشه راه پیاده‌سازی و امکاناتی که به‌زودی اینجا قرار می‌گیرند"
          />
          <CardBody>
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">
                <Icon aria-hidden className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-sm text-muted">
                  این ماژول در{" "}
                  <span className="font-medium text-foreground">
                    {milestoneLabel(item.milestone)}
                  </span>{" "}
                  پیاده‌سازی می‌شود. تا آن زمان، این صفحه فقط راهنمای مسیر است و
                  داده‌ای ثبت یا نمایش نمی‌دهد.
                </p>
              </div>
            </div>

            <ul className="mt-4 grid gap-2 sm:grid-cols-2">
              {item.highlights.map((highlight) => (
                <li
                  key={highlight}
                  className="flex items-start gap-2 rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
                >
                  <span
                    aria-hidden
                    className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary"
                  />
                  <span>{highlight}</span>
                </li>
              ))}
            </ul>

            <p className="mt-4 flex items-center gap-2 text-xs text-muted">
              <Construction aria-hidden className="h-3.5 w-3.5" />
              برای پیگیری پیشرفت، به صفحه داشبورد و بخش «نقشه راه پروژه» مراجعه کنید.
            </p>
          </CardBody>
        </Card>
      </div>
    </>
  );
}
