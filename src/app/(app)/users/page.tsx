import { Suspense } from "react";
import { PageHeader } from "@/components/ui/page-header";
import { SuspenseLoader } from "@/components/ui/suspense-loader";
import { UsersContent } from "./users-content";

export const metadata = {
  title: "کاربران و دسترسی‌ها",
};

export default function UsersPage() {
  return (
    <>
      <PageHeader
        title="کاربران و دسترسی‌ها"
        description="مدیریت نقش‌ها و سطوح دسترسی تیم"
      />

      <Suspense fallback={<SuspenseLoader text="در حال بارگذاری فهرست کاربران…" />}>
        <UsersContent />
      </Suspense>
    </>
  );
}
