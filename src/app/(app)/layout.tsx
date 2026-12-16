import type { ReactNode } from "react";
import { Suspense } from "react";
import { MobileHeader } from "@/components/layout/mobile-header";
import { MobileNav } from "@/components/layout/mobile-nav";
import { Sidebar } from "@/components/layout/sidebar";
import { TodayBadge } from "@/components/layout/today-badge";
import { UserBox, UserBoxSkeleton } from "@/components/layout/user-box";

/**
 * پوسته اصلی برنامه: منوی کناری دسکتاپ، هدر و نوار پایین موبایل.
 * همه ماژول‌ها داخل این گروه مسیر قرار می‌گیرند تا چیدمان یکسان داشته باشند.
 *
 * UserBox کوکی نشست را می‌خواند، پس داخل <Suspense> است تا پوسته استاتیک
 * صفحه فوری نمایش داده شود (الگوی Cache Components در Next.js 16).
 */
export default function AppLayout({ children }: { children: ReactNode }) {
  const userFooter = (
    <Suspense fallback={<UserBoxSkeleton />}>
      <UserBox />
    </Suspense>
  );

  return (
    <>
      <Sidebar
        footer={
          <div className="space-y-2.5">
            {userFooter}
            <div className="px-1">
              <TodayBadge />
            </div>
          </div>
        }
      />

      <div className="flex min-h-screen flex-col lg:ps-64">
        <MobileHeader badge={<TodayBadge />} />
        <main className="flex-1 px-4 py-5 pb-24 sm:px-6 lg:px-8 lg:pb-8">
          {children}
        </main>
      </div>

      <MobileNav footer={userFooter} />
    </>
  );
}
