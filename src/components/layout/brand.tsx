import { Coffee } from "lucide-react";
import { APP_NAME } from "@/lib/env";
import { APP_VERSION } from "@/lib/version";

/** نشان برند کافه — در منوی کناری و هدر موبایل. */
export function BrandMark({ showVersion = false }: { showVersion?: boolean }) {
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <span
        aria-hidden
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-fg"
      >
        <Coffee className="h-4 w-4" />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-sm font-bold text-foreground">
          {APP_NAME}
        </span>
        {showVersion ? (
          <span className="block text-[11px] text-muted" dir="ltr">
            نسخه {APP_VERSION}
          </span>
        ) : null}
      </span>
    </div>
  );
}
