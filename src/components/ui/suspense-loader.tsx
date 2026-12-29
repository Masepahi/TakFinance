import { Spinner } from "./spinner";
import { cn } from "cn";

/**
 * لودر داخل `<Suspense fallback={…}>` — جایگزین ۱۳ کپی یکسان
 * «کارت + Loader2 چرخان» در صفحات.
 */
export function SuspenseLoader({
  text = "در حال بارگذاری…",
  className,
}: {
  text?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex items-center gap-2 rounded-xl border border-border bg-surface px-4 py-6 text-sm text-muted",
        className,
      )}
    >
      <Spinner className="size-4" aria-hidden />
      {text}
    </div>
  );
}
