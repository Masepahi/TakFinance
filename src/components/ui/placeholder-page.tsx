import { Construction } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { milestoneLabel, type NavItem } from "@/lib/navigation";

/**
 * صفحه جای‌نگهدار برای ماژول‌هایی که هنوز پیاده‌سازی نشده‌اند.
 *
 * هدف: صفحه واقعی و قابل پیمایش است (نه طرح ماکت)، و صادقانه وضعیت ماژول
 * و آنچه قرار است پیاده‌سازی شود را نشان می‌دهد. هیچ داده ساختگی‌ای نمایش داده نمی‌شود.
 */
export function PlaceholderPage({ item }: { item: NavItem }) {
  const Icon = item.icon;

  return (
    <>
      <PageHeader
        title={item.label}
        description={item.description}
        badge={
          <Badge tone="warning">
            {milestoneLabel(item.milestone)} — در حال توسعه
          </Badge>
        }
      />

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
                  این ماژول در <span className="font-medium text-foreground">{milestoneLabel(item.milestone)}</span>{" "}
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
