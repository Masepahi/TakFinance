import type { ReactNode } from "react";
import { MobileHeader } from "@/components/layout/mobile-header";
import { MobileNav } from "@/components/layout/mobile-nav";
import { Sidebar } from "@/components/layout/sidebar";
import { TodayBadge } from "@/components/layout/today-badge";

/**
 * پوسته اصلی برنامه: منوی کناری دسکتاپ، هدر و نوار پایین موبایل.
 * همه ماژول‌ها داخل این گروه مسیر قرار می‌گیرند تا چیدمان یکسان داشته باشند.
 */
export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <Sidebar footer={<TodayBadge />} />

      <div className="flex min-h-screen flex-col lg:ps-64">
        <MobileHeader badge={<TodayBadge />} />
        <main className="flex-1 px-4 py-5 pb-24 sm:px-6 lg:px-8 lg:pb-8">
          {children}
        </main>
      </div>

      <MobileNav />
    </>
  );
}
