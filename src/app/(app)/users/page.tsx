import { Suspense } from "react";
import { Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/page-header";
import { UsersContent } from "./users-content";

export const metadata = {
  title: "کاربران و دسترسی‌ها",
};

export default function UsersPage({ searchParams }: PageProps<"/users">) {
  return (
    <>
      <PageHeader
        title="کاربران و دسترسی‌ها"
        description="مدیریت نقش‌ها و سطوح دسترسی تیم"
        badge={<Badge tone="brand">مرحله M1</Badge>}
      />

      <Suspense fallback={<UsersFallback />}>
        <UsersContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

function UsersFallback() {
  return (
    <div className="flex items-center gap-2 rounded-xl border border-border bg-surface px-4 py-6 text-sm text-muted">
      <Loader2 aria-hidden className="h-4 w-4 animate-spin" />
      در حال بارگذاری فهرست کاربران…
    </div>
  );
}
