import { Suspense } from "react";
import { Loader2 } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { SettingsContent } from "./settings-content";

export const metadata = {
  title: "تنظیمات",
};

export default function SettingsPage({ searchParams }: PageProps<"/settings">) {
  return (
    <>
      <PageHeader
        title="تنظیمات"
        description="پیکربندی کافه، روش‌های پرداخت و واحدها"
       
      />

      <Suspense fallback={<SettingsFallback />}>
        <SettingsContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

function SettingsFallback() {
  return (
    <div className="flex items-center gap-2 rounded-xl border border-border bg-surface px-4 py-6 text-sm text-muted">
      <Loader2 aria-hidden className="h-4 w-4 animate-spin" />
      در حال بارگذاری تنظیمات…
    </div>
  );
}
