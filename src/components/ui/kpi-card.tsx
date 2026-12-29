import type { ReactNode } from "react";
import { Card } from "./card";
import { cn } from "cn";

type KpiTone = "neutral" | "brand" | "success" | "warning" | "danger" | "info";

const toneValueClass: Record<KpiTone, string> = {
  neutral: "text-foreground",
  brand: "text-primary",
  success: "text-success",
  warning: "text-warning",
  danger: "text-danger",
  info: "text-info",
};

/**
 * کارت شاخص کلیدی (KPI) — جایگزین ۵ نسخه واگرای محلی (Kpi/KpiCard) در
 * داشبورد، مالی، تحلیل، نقطه سربه‌سر و جزئیات پشتیبان.
 *
 * - `label` برچسب کوچک بالا، `value` مقدار اصلی درشت، `sub` توضیح اختیاری زیر مقدار.
 * - `icon` آیکون اختیاری؛ `tone` رنگ مقدار را تعیین می‌کند.
 */
export function KpiCard({
  label,
  value,
  sub,
  icon,
  tone = "neutral",
  className,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  icon?: ReactNode;
  tone?: KpiTone;
  className?: string;
}) {
  return (
    <Card
      as="div"
      className={cn("flex flex-col gap-1 p-4", className)}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-muted">{label}</span>
        {icon ? (
          <span className="text-muted opacity-70 [&_svg:not([class*='size-'])]:size-4">
            {icon}
          </span>
        ) : null}
      </div>
      <p
        className={cn(
          "text-lg font-bold tabular-nums leading-tight",
          toneValueClass[tone],
        )}
      >
        {value}
      </p>
      {sub ? <p className="text-[11px] leading-4 text-muted">{sub}</p> : null}
    </Card>
  );
}
