import { Suspense } from "react";
import { PageHeader } from "@/components/ui/page-header";
import { SuspenseLoader } from "@/components/ui/suspense-loader";
import { SettingsContent } from "./settings-content";

export const metadata = {
  title: "تنظیمات",
};

export default function SettingsPage() {
  return (
    <>
      <PageHeader
        title="تنظیمات"
        description="پیکربندی کافه، روش‌های پرداخت و واحدها"
      />

      <Suspense fallback={<SuspenseLoader text="در حال بارگذاری تنظیمات…" />}>
        <SettingsContent />
      </Suspense>
    </>
  );
}
