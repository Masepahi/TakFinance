import type { ReactNode } from "react";

/**
 * سربرگ استاندارد همه صفحه‌ها: عنوان، توضیح و محل قرارگیری اقدامات.
 * در حالت موبایل و دسکتاپ یکسان و تمیز نمایش داده می‌شود.
 */
export function PageHeader({
  title,
  description,
  badge,
  actions,
}: {
  title: string;
  description?: string;
  badge?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="mb-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-lg font-bold text-foreground sm:text-xl">{title}</h1>
            {badge}
          </div>
          {description ? (
            <p className="mt-1 max-w-2xl text-sm text-muted">{description}</p>
          ) : null}
        </div>
        {actions ? (
          <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>
        ) : null}
      </div>
    </header>
  );
}
